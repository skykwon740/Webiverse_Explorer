"""Prepare canonical Korean Wikipedia pages and playable links from one verified dump."""
from array import array
import bz2
from collections import Counter
from contextlib import closing
import gzip
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys
from xml.etree.ElementTree import iterparse

PREFIX = 'kowiki-latest-'
RELEASE = '20261101'
PAGE = re.compile(rb"\((\d+),'disambiguation',")
TARGET = re.compile(rb"\((\d+),0,'((?:[^'\\]|\\.)*)'\)")
LINK = re.compile(rb"\((\d+),0,(\d+)\)")
WIKILINK = re.compile(r"\[\[([^][|#]+)(?:#[^][|]*)?(?:\|([^][]*))?\]\]")
REMOVE_INLINE = re.compile(r"<!--[\s\S]*?-->|<ref\b[^>]*>[\s\S]*?</ref>|<ref\b[^>]*?/>|<[^>]+>|\{\{[^{}]*\}\}")
RELATED = re.compile(r"일종|한 종류|분류|속한|속하는|부분|구성|사용|쓰이|발명|탄생|동의어|부른다")
EMPTY = re.compile(r'\s+')
INTRO_BLOCK = re.compile(r'<!--|-->|\{\{|\}\}|\{\||\|\}')
MEDIA_PREFIX = re.compile(r'\[\[(?:파일|그림|분류|File|Image|Category)\s*:', re.I)
SQL_SPLIT = re.compile(rb"\\([0bnrtZ'\"\\%_])")
SQL_CHAR = {
    b'0': b'\0', b'b': b'\b', b'n': b'\n', b'r': b'\r',
    b't': b'\t', b'Z': b'\x1a',
}

def title_key(title):
    return title.strip().replace(' ', '_')

def md5_verified(root, names):
    checks = {}
    for line in (root / (PREFIX + 'md5sums.txt')).read_text(encoding='utf-8').splitlines():
        fields = line.split()
        if len(fields) == 2:
            checks[fields[1]] = fields[0]
    for name in names:
        with (root / (PREFIX + name)).open('rb') as stream:
            actual = hashlib.file_digest(stream, 'md5').hexdigest()
        expected = checks.get(f'kowiki-{RELEASE}-{name}')
        if not expected or actual != expected:
            raise ValueError(f'{name} does not match the {RELEASE} dump: {actual}')
        print(f'{name}: MD5 {actual}', flush=True)

def sql_rows(root, name, expression):
    with gzip.open(root / (PREFIX + name), 'rb') as source:
        for line in source:
            if line.startswith((b'(', b'INSERT INTO ')):
                yield from expression.finditer(line)

def link_alias(raw):
    unescaped = SQL_SPLIT.sub(lambda m: SQL_CHAR.get(m[1], m[1]), raw)
    return unescaped.decode('utf-8', errors='replace')

def introductory_paragraph(text):
    templates = tables = 0
    comment = False
    for raw in text.splitlines():
        pieces = []
        cursor = 0
        for token in INTRO_BLOCK.finditer(raw):
            if not (comment or templates or tables):
                pieces.append(raw[cursor:token.start()])
            cursor = token.end()
            marker = token[0]
            if marker == '<!--':
                comment = True
            elif marker == '-->':
                comment = False
            elif not comment:
                if marker == '{{':
                    templates += 1
                elif marker == '}}':
                    templates = max(0, templates - 1)
                elif not templates:
                    tables = max(0, tables + (1 if marker == '{|' else -1))
        if not (comment or templates or tables):
            pieces.append(raw[cursor:])
        line = ''.join(pieces).strip()
        if not line or line.startswith(('*', '#', ';', ':', '|', '!', '=', '{', '}')) or MEDIA_PREFIX.match(line):
            continue
        line = REMOVE_INLINE.sub(' ', line)
        line = WIKILINK.sub(lambda m: m[2] or m[1], line).replace("'''", '').replace("''", '')
        line = EMPTY.sub(' ', line).strip()
        if len(line) >= 8:
            return line[:150]
    return ''

def article_text(text):
    context = Counter()
    relations = set()
    for raw in text.splitlines():
        if not raw.strip() or raw.lstrip().startswith(('{', '|', '!', '=', '[[분류:', '[[파일:')):
            continue
        line = REMOVE_INLINE.sub(' ', raw)
        links = {title_key(m[1]) for m in WIKILINK.finditer(line)}
        links = {title for title in links if title and ':' not in title}
        context.update(links)
        if links and RELATED.search(line):
            relations.update(links)
    return introductory_paragraph(text), [[word, count, 2 if word in relations else 0] for word, count in context.items()]

def as_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))

def make_catalog(root):
    md5_verified(root, ['pages-articles.xml.bz2', 'page_props.sql.gz'])
    disambiguation = {int(m[1]) for m in sql_rows(root, 'page_props.sql.gz', PAGE)}
    catalog = root / 'catalog.sqlite'
    temp_catalog = root / 'catalog.tmp.sqlite'
    temp_pages = root / 'pages.tmp.ndjson'
    temp_catalog.unlink(missing_ok=True)
    count = 0
    redirects = 0
    with closing(sqlite3.connect(temp_catalog)) as db, \
         bz2.open(root / (PREFIX + 'pages-articles.xml.bz2'), 'rb') as source, \
         temp_pages.open('w', encoding='utf-8', newline='\n') as output:
        db.execute('PRAGMA journal_mode=OFF')
        db.execute('PRAGMA synchronous=OFF')
        db.execute('CREATE TABLE docs(id INTEGER PRIMARY KEY,title TEXT NOT NULL,redirect TEXT,context TEXT)')
        events = iterparse(source, events=('start', 'end'))
        _, xml = next(events)
        namespace = xml.tag.split('}', 1)[0] + '}'
        batch = []
        for event, elem in events:
            if event != 'end' or elem.tag != namespace + 'page':
                continue
            if elem.findtext(namespace + 'ns') == '0':
                page_id = int(elem.findtext(namespace + 'id'))
                name = elem.findtext(namespace + 'title')
                redirect_node = elem.find(namespace + 'redirect')
                if redirect_node is not None:
                    redirect = title_key(redirect_node.get('title', '').split('#', 1)[0])
                    batch.append((page_id, title_key(name), redirect, None))
                    redirects += 1
                elif page_id not in disambiguation:
                    revision = elem.find(namespace + 'revision')
                    body = revision.findtext(namespace + 'text', '') if revision is not None else ''
                    lead, contexts = article_text(body or '')
                    batch.append((page_id, title_key(name), None, as_json(contexts)))
                    output.write(as_json({'id': page_id, 'title': name, 'lead': lead}) + '\n')
                    count += 1
                    if count % 65536 == 0:
                        print(f'Catalog {count} documents ({redirects} redirects)', flush=True)
            xml.clear()
            if len(batch) >= 2000:
                db.executemany('INSERT INTO docs VALUES (?,?,?,?)', batch)
                batch.clear()
        db.executemany('INSERT INTO docs VALUES (?,?,?,?)', batch)
        db.commit()
    temp_catalog.replace(catalog)
    temp_pages.replace(root / 'pages.ndjson')
    print(f'Catalog complete: {count} documents, {redirects} redirects', flush=True)

def make_links(root):
    md5_verified(root, ['pagelinks.sql.gz', 'linktarget.sql.gz'])
    with closing(sqlite3.connect(root / 'catalog.sqlite')) as db:
        pages = {title: page_id for page_id, title in db.execute('SELECT id,title FROM docs WHERE redirect IS NULL')}
        redirects = dict(db.execute('SELECT title,redirect FROM docs WHERE redirect IS NOT NULL'))
        ids = set(pages.values())
        def resolve(title):
            for _ in range(8):
                actual = pages.get(title)
                if actual:
                    return actual
                title = redirects.get(title)
                if not title:
                    return 0
            return 0

        targets = array('I', [0]) * 7_000_000
        for m in sql_rows(root, 'linktarget.sql.gz', TARGET):
            target_id = int(m[1])
            actual = resolve(link_alias(m[2]))
            if not actual:
                continue
            if target_id >= len(targets):
                targets.extend(array('I',[0]) * max(250_000,target_id + 1 - len(targets)))
            targets[target_id] = actual

        # Wikimedia exports this table in target order. Group compact numeric IDs by source.
        by_source = {}
        raw_count = 0
        for m in sql_rows(root, 'pagelinks.sql.gz', LINK):
            source, target_id = int(m[1]), int(m[2])
            raw_count += 1
            if source not in ids or target_id >= len(targets):
                continue
            target = targets[target_id]
            if not target or target == source:
                continue
            links = by_source.get(source)
            if links is None:
                links = by_source[source] = array('I')
            links.append(target)
            if raw_count % 10_000_000 == 0:
                print(f'Parsed {raw_count} namespace-0 source rows', flush=True)

        docs = iter(db.execute('SELECT id,context FROM docs WHERE redirect IS NULL ORDER BY id'))
        doc = next(docs, (None, None))
        tmp = root / 'links.tmp.ndjson'
        emitted = 0
        edge_count = 0
        with tmp.open('w', encoding='utf-8', newline='\n') as result:
            def emit(source, links):
                nonlocal doc, emitted, edge_count
                if source not in ids or not links:
                    return
                while doc[0] is not None and doc[0] < source:
                    doc = next(docs, (None, None))
                assert doc[0] == source, f'Missing context for {source}'
                signals = {}
                for title, cooccurrences, kind in json.loads(doc[1]):
                    target = resolve(title)
                    if target and target in links:
                        old = signals.get(target, (0, 0))
                        signals[target] = (max(old[0], cooccurrences), max(old[1], kind))
                result.write(as_json([source, [[target, *signals.get(target, (0, 0))]
                                               for target in sorted(links)]]) + '\n')
                emitted += 1
                edge_count += len(links)
                if emitted % 65536 == 0:
                    print(f'Links prepared for {emitted} documents ({edge_count} canonical links)', flush=True)

            for source in sorted(by_source):
                emit(source, set(by_source.pop(source)))
    tmp.replace(root / 'links.ndjson')
    print(f'Canonical graph complete: {emitted} documents, {edge_count} links from {raw_count} namespace-0 source rows', flush=True)

def refresh_leads(root, output):
    """Keep the checked graph and catalog order while correcting the model's input text."""
    md5_verified(root, ['pages-articles.xml.bz2'])
    output.mkdir(parents=True, exist_ok=True)
    tmp = output / 'pages.tmp.ndjson'
    count = changed = 0
    with (root / 'pages.ndjson').open(encoding='utf-8') as previous, \
         bz2.open(root / (PREFIX + 'pages-articles.xml.bz2'), 'rb') as source, \
         tmp.open('w', encoding='utf-8', newline='\n') as result:
        originals = map(json.loads, previous)
        article = next(originals, None)
        events = iterparse(source, events=('start', 'end'))
        _, xml = next(events)
        namespace = xml.tag.split('}', 1)[0] + '}'
        for event, elem in events:
            if event != 'end' or elem.tag != namespace + 'page':
                continue
            if article and int(elem.findtext(namespace + 'id')) == article['id']:
                if elem.findtext(namespace + 'title') != article['title']:
                    raise ValueError(f"Different article at page ID {article['id']}")
                revision = elem.find(namespace + 'revision')
                body = revision.findtext(namespace + 'text', '') if revision is not None else ''
                lead = introductory_paragraph(body or '')
                changed += lead != article['lead']
                result.write(as_json({**article, 'lead': lead}) + '\n')
                count += 1
                article = next(originals, None)
                if count % 131072 == 0:
                    print(f'Checked {count} article introductions ({changed} changes)', flush=True)
            xml.clear()
        if article:
            raise ValueError(f"Article missing from the checked dump: {article['id']}")
    tmp.replace(output / 'pages.ndjson')
    print(f'Checked {count} article introductions: {changed} changed, {count - changed} reused', flush=True)

if __name__ == '__main__':
    verb, directory, *extra = sys.argv[1:]
    tasks = {'catalog': make_catalog, 'links': make_links, 'leads': refresh_leads}
    tasks[verb](Path(directory), *map(Path, extra))
