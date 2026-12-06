async function api(lang, p) {
  const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ ...p, format: 'json', origin: '*' }));
  if (!r.ok) throw new Error('위키백과 응답을 받지 못했습니다. 다시 시도해 주세요.');
  const d = await r.json();
  if (d.error) throw new Error(d.error.info || '위키백과 요청이 거절되었습니다.');
  return d;
}
// 단어 → 위키백과 문서 (12/06 수정: '인간'이 '인간의 음경'으로 가던 문제)
// 1. 입력을 제목으로 바로 찾는다. 넘겨주기를 따라간다 (위키백과 검색창에 치고 엔터와 같다: '인간' → '사람')
// 2. 없으면 본문 검색 상위 결과 중 띄어쓰기·대소문자·괄호를 뺐을 때 입력과 완전히 같은 제목만 쓴다 ('뉴욕시' → '뉴욕 시')
//    제목이 입력을 품기만 하는 문서('인간의 음경')나 입력 속 다른 단어의 문서는 쓰지 않는다
// 3. 둘 다 없으면 '위키백과에 없는 단어'다 (팀 결정: 이 이름의 외계인이 없다는 안내)
async function search(lang, q) {
  const word = (q || '').replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!word) return undefined;
  const direct = await lookupTitle(lang, word);
  if (direct) return direct;
  const d = await api(lang, { action: 'query', list: 'search', srsearch: word, srlimit: 5, srnamespace: 0 });
  return matchTitle(word, (d.query?.search ?? []).map(r => r.title));
}
// 제목 그대로의 문서 (넘겨주기·표기 정리 따라감). 없으면 undefined
async function lookupTitle(lang, title) {
  const t = await api(lang, { action: 'query', titles: title, redirects: 1 });
  const page = Object.values(t.query?.pages ?? {})[0];
  return page && !('missing' in page) && !('invalid' in page) ? page.title : undefined;
}
const clean = s => (s || '').replace(/\s*[(（][^)）]*[)）]/g, '').replace(/\s+/g, ' ').trim();
const squash = s => clean(s).normalize('NFKC').toLowerCase().replace(/\s+/g, '');
// 띄어쓰기·대소문자·괄호를 빼고 입력과 완전히 같은 첫 제목 (검색 순서대로). 없으면 undefined
function matchTitle(q, titles) {
  const want = squash(q);
  if (!want) return undefined;
  return titles.find(t => squash(t) === want);
}
const firstLine = (text, max) => {
  const line = (text.match(/^.*?(다\.|\.\s)/) || [text])[0].trim();
  return line.length > max ? line.slice(0, max) + '…' : line;
};
// one short line saying what the word is
async function describe(lang, title) {
  try {
    const d = await api(lang, { action: 'query', prop: 'extracts', exintro: 1, explaintext: 1, exchars: 160, titles: title, redirects: 1 });
    return firstLine(clean(Object.values(d.query.pages)[0].extract), 70);
  } catch { return ''; }
}

// 정보창: 문서 첫 문장과 대표 이미지 하나(있으면). 문서가 없으면 null
async function story(lang, title) {
  const d = await api(lang, { action: 'query', prop: 'extracts|pageimages', exintro: 1, explaintext: 1, exsentences: 1,
    piprop: 'thumbnail', pithumbsize: 400, titles: title, redirects: 1 });
  const page = Object.values(d.query?.pages ?? {})[0];
  if (!page || 'missing' in page || 'invalid' in page) return null;
  if (Number.isInteger(page.pageid)) familyPageIds.set(lang + ':' + title, page.pageid);
  const text = clean(page.extract), image = page.thumbnail?.source;
  return { t: page.title, summary: text.length > 360 ? text.slice(0, 360) + '…' : text, ...(image ? { image } : {}) };
}

// 가족 후보에서 빼는 문서: 날짜·연도·숫자·목록 (사용자 결정 2026-11-21)
const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
const REFERENCE = [
  /^[+-]?\d+(?:[.,]\d+)*(?:\s*\((?:수|숫자|number|integer|year)\))?$/i,
  /^(?:(?:기원전\s*|서기\s*)?\d{1,4}(?:\s*(?:년대?|세기)|s|\s+(?:BC|BCE|AD|CE))|(?:BC|BCE|AD|CE)\s+\d{1,4})$/i,
  /^(?:(?:기원전\s*|서기\s*)?\d{1,4}년\s*)?\d{1,2}월(?:\s*\d{1,2}일)?$/,
  new RegExp(`^(?:(?:${MONTH}) \\d{1,2}(?:, \\d{1,4})?|\\d{1,2} (?:${MONTH})(?: \\d{1,4})?)$`, 'i'),
  /^\d{1,2}(?:st|nd|rd|th) century(?: (?:BC|BCE|AD|CE))?$/i,
  /^(?:lists?|index|table) of\b|\s(?:목록|리스트|연표)(?:\s*\([^()]+\))?$/i,
];
function isReferenceTitle(title) {
  const t = title.normalize('NFKC').replace(/\s+/g, ' ').trim();
  return REFERENCE.some(pattern => pattern.test(t));
}

// 문서 안의 모든 링크 단어(최대 3,000개). 링크 API는 가나다순으로 500개씩 주므로 끝까지 이어 받는다
const LINK_BATCHES = 6;
const familyPageIds = new Map();
const familyPageId = (lang, title) => familyPageIds.get(lang + ':' + title);
async function familyPool(lang, title) {
  const found = new Set();
  let more = {};
  for (let i = 0; i < LINK_BATCHES && more; i++) {
    const d = await api(lang, { action: 'query', prop: 'links', titles: title, plnamespace: 0, pllimit: 'max', redirects: 1, ...more });
    for (const page of Object.values(d.query?.pages ?? {})) {
      if (Number.isInteger(page.pageid)) familyPageIds.set(lang + ':' + title, page.pageid);
      for (const link of page.links ?? []) found.add(link.title);
    }
    more = d.continue;
  }
  return [...found].filter(t => t !== title && !isReferenceTitle(t));
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
// 무작위 순서로 10개씩 확인해 실제 문서이고 동음이의 문서가 아닌 후보를 count개까지 고른다.
// avoid: 직전에 보여준 후보. 다른 후보가 모자랄 때만 다시 나온다
const CHECK_LIMIT = 40;
async function family(lang, pool, { count = 3, exclude = [], avoid = [], avoidIds = [], random = Math.random } = {}) {
  const skip = new Set(exclude), later = new Set(avoid), picked = [], spare = [];
  const byId = typeof pool[0] === 'number', laterKeys = byId ? new Set(avoidIds) : later;
  const order = shuffle(pool.filter(t => !skip.has(t)), random).sort((a, b) => laterKeys.has(a) - laterKeys.has(b));
  const taken = t => picked.some(c => c.t === t) || spare.some(c => c.t === t);
  for (let i = 0; picked.length < count && i < Math.min(order.length, CHECK_LIMIT); i += 10) {
    const batch = order.slice(i, i + 10);
    const d = await api(lang, { action: 'query', [byId ? 'pageids' : 'titles']: batch.join('|'), prop: 'pageprops|extracts', ppprop: 'disambiguation',
      exintro: 1, explaintext: 1, exsentences: 1, exlimit: 'max', redirects: 1 });
    const q = d.query ?? {}, pages = new Map(Object.values(q.pages ?? {}).map(p => [byId ? p.pageid : p.title, p]));
    const resolve = t => { for (const step of [q.normalized, q.redirects]) t = step?.find(x => x.from === t)?.to ?? t; return t; };
    for (const t of batch) {
      const p = pages.get(byId ? t : resolve(t));
      if (!p || 'missing' in p || 'invalid' in p || p.ns !== 0 || p.pageprops || isReferenceTitle(p.title) ||
        skip.has(p.title) || taken(p.title)) continue;
      const candidate = { t: p.title, d: firstLine(clean(p.extract), 60) };
      if (Number.isInteger(p.pageid)) candidate.pageId = p.pageid;
      (later.has(p.title) ? spare : picked).push(candidate);
      if (picked.length === count) break;
    }
  }
  return picked.concat(spare).slice(0, count);
}

export {search, describe, story, familyPool, familyPageId, family, isReferenceTitle, matchTitle};
