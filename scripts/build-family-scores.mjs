import {createReadStream} from 'node:fs';
import {mkdir,open,readFile,readdir,rename,stat,truncate,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isReferenceTitle} from '../src/content/wikipedia.js';

const SHARDS=8192, DIMENSIONS=384, BATCH=32, EMBEDDING_MAX_TOKENS=64;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const keyTitle=title=>title.replaceAll('_',' ').trim().normalize('NFC');
const wikiApi='https://ko.wikipedia.org/w/api.php';
const agent='UMM-family-build/1.0 (https://github.com/skykwon740/umm)';

async function requestWiki(params) {
  const query=new URLSearchParams({action:'query',format:'json',formatversion:'2',maxlag:'5',...params});
  for(let attempt=0;attempt<4;attempt++) {
    await pause(attempt?1500*attempt:360);
    const response=await fetch(wikiApi+'?'+query,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(30000)});
    if([429,503].includes(response.status)){
      const seconds=Number(response.headers.get('retry-after'));
      if(Number.isFinite(seconds)&&seconds>0)await pause(seconds*1000);
      continue;
    }
    if(!response.ok)throw new Error('Wikipedia HTTP '+response.status);
    const result=await response.json();
    if(result.error?.code==='maxlag')continue;
    if(result.error)throw new Error(result.error.info);
    return result;
  }
  throw new Error('Wikimedia did not return a usable response after retrying.');
}

async function collectSample(titles, directory) {
  const pages=new Map(),aliases=new Map(),outgoing=new Map();
  const collect=async group=>{
    for(let start=0;start<group.length;start+=20) {
      const result=await requestWiki({titles:group.slice(start,start+20).join('|'),redirects:'1',
        prop:'pageprops|extracts',ppprop:'disambiguation',exintro:'1',explaintext:'1',exsentences:'3',exlimit:'max'});
      for(const alias of [...(result.query.normalized??[]),...(result.query.redirects??[])]) aliases.set(keyTitle(alias.from),keyTitle(alias.to));
      for(const item of result.query.pages) {
        if(!item.pageid||item.ns!==0||item.pageprops?.disambiguation!==undefined)continue;
        const title=keyTitle(item.title);
        const text=item.extract??'';
        pages.set(title,{id:item.pageid,title,lead:text.split(/\n/u)[0]});
      }
    }
  };
  function find(title) {
    let key=keyTitle(title);
    for(let step=0;step<5&&aliases.has(key);step++)key=aliases.get(key);
    return pages.get(key);
  }
  await collect(titles);
  for(const title of titles) {
    const source=find(title);
    if(!source||outgoing.has(source.id))continue;
    let more={},names=new Set(),text='';
    while(more) {
      const result=await requestWiki({pageids:source.id,prop:'links|extracts',plnamespace:'0',pllimit:'max',
        explaintext:'1',exchars:'1200',...more});
      const [page]=result.query.pages;
      text=page.extract||text;
      for(const link of page.links??[])names.add(link.title);
      more=result.continue;
    }
    const unresolved=[...names].filter(name=>!pages.has(keyTitle(name))&&!aliases.has(keyTitle(name)));
    await collect(unresolved);
    const edges=[];
    for(const name of names) {
      const target=find(name);
      if(!target||target.id===source.id)continue;
      const mentions=text.split(/\n|(?<=[.?!])\s+/u).filter(s=>s.includes(name)||s.includes(target.title)).length;
      const inDefinition=source.lead.includes(target.title)||target.lead.includes(source.title);
      edges.push([target.id,mentions,inDefinition?2:0]);
    }
    outgoing.set(source.id,[source.id,edges]);
    console.log(source.title+': '+new Set(edges.map(e=>e[0])).size+' document links');
  }
  await mkdir(directory,{recursive:true});
  await writeFile(path.join(directory,'pages.ndjson'),[...pages.values()].sort((a,b)=>a.id-b.id).map(o=>JSON.stringify(o)).join('\n')+'\n');
  await writeFile(path.join(directory,'links.ndjson'),[...outgoing.values()].sort((a,b)=>a[0]-b[0]).map(o=>JSON.stringify(o)).join('\n')+'\n');
}

async function* rows(filename) {
  const stream=createReadStream(filename,{encoding:'utf8'});
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  for await(const line of lines) if(line.trim())yield JSON.parse(line);
}

const clamp=value=>Math.max(0,Math.min(1,value));
export function scoreEdge(cosine, mentions, relation) {
  const meaning=clamp((cosine-.70)/.27);
  const context=clamp(Math.log2(1+mentions)/2.5);
  const structure=clamp(relation/3);
  const raw=.7*meaning+.15*context+.15*structure;
  // Across the 12-topic calibration sample, 20–72 spans nearly all raw edge scores.
  return Math.round(100*clamp((raw-.20)/.52));
}

export function definitionEvidence(from, to) {
  const appears=(article,title)=>title.length>=2&&article.lead.includes(title);
  return Number(appears(from,to.title))+Number(appears(to,from.title));
}

function cosineBetween(vectors, from, to) {
  let dot=0,left=0,right=0;
  for(let k=0;k<DIMENSIONS;k++) {
    const a=vectors[from+k],b=vectors[to+k];
    dot+=a*b;left+=a*a;right+=b*b;
  }
  return dot/(Math.sqrt(left*right)||1);
}

async function catalogFingerprint(directory) {
  const hash=createHash('sha256');
  hash.update('Xenova/multilingual-e5-small/q8/mean-normalized/max-tokens-'+EMBEDDING_MAX_TOKENS+'\n');
  for await(const data of createReadStream(path.join(directory,'pages.ndjson')))hash.update(data);
  return hash.digest('hex');
}

async function reusableVectors(pages, directory) {
  if(!directory)return null;
  const filename=path.join(directory,'e5-int8.bin');
  if(await readFile(filename+'.sha256','utf8')!==await catalogFingerprint(directory)) {
    throw new Error('The previous embeddings do not match the catalog');
  }
  const bytes=await readFile(filename),reuse=new Uint8Array(pages.length);
  if(bytes.length!==pages.length*DIMENSIONS)throw new Error('Incorrect previous embedding length');
  let index=0;
  for await(const previous of rows(path.join(directory,'pages.ndjson'))) {
    const current=pages[index];
    if(current?.id!==previous.id||current.title!==previous.title)throw new Error('The article catalog order changed');
    reuse[index++]=Number(current.lead===previous.lead);
  }
  if(index!==pages.length)throw new Error('The article catalog length changed');
  console.log('Reusing '+reuse.reduce((a,b)=>a+b,0)+' of '+pages.length+' previous embeddings');
  return {bytes,reuse};
}

async function encode(pages, modelModule, modelCache, dataRoot, previousRoot) {
  const vectorPath=path.join(dataRoot,'e5-int8.bin');
  const partial=vectorPath+'.tmp', fingerprintFile=vectorPath+'.sha256';
  const expected=pages.length*DIMENSIONS;
  const fingerprint=await catalogFingerprint(dataRoot);
  let complete=false, written=0;
  try {
    if(await readFile(fingerprintFile,'utf8')===fingerprint) {
      complete=(await stat(vectorPath).catch(()=>null))?.size===expected;
      written=Math.min(expected,(await stat(partial).catch(()=>null))?.size??0);
    } else await writeFile(partial,'');
  } catch(error) {if(error.code!=='ENOENT')throw error;}
  if(complete)return readFile(vectorPath);
  const previous=await reusableVectors(pages,previousRoot);
  await writeFile(fingerprintFile,fingerprint);
  if(written%DIMENSIONS) {
    written-=written%DIMENSIONS;
    await truncate(partial,written);
  }
  const {pipeline,env}=await import(pathToFileURL(path.resolve(modelModule)).href);
  env.cacheDir=path.resolve(modelCache);
  env.allowRemoteModels=false;
  env.allowLocalModels=true;
  env.localModelPath=path.resolve(modelCache)+path.sep;
  // The model directory is written by Transformers.js when the public weights are fetched.
  const model=await pipeline('feature-extraction','Xenova/multilingual-e5-small',{
    dtype:'q8',cache_dir:path.resolve(modelCache),local_files_only:true,
    session_options:{intraOpNumThreads:4,interOpNumThreads:1},
  });
  model.tokenizer.model_max_length=EMBEDDING_MAX_TOKENS;
  const file=await open(partial,written?'a':'w');
  try {
    for(let from=written/DIMENSIONS;from<pages.length;from+=BATCH) {
      const batch=pages.slice(from,from+BATCH),input=[],positions=[];
      const quantized=new Int8Array(batch.length*DIMENSIONS);
      for(const [offset,page] of batch.entries()) {
        const oldIndex=from+offset;
        if(previous?.reuse[oldIndex]) {
          const start=oldIndex*DIMENSIONS;
          quantized.set(previous.bytes.subarray(start,start+DIMENSIONS),offset*DIMENSIONS);
        } else {
          positions.push(offset);input.push('query: '+page.title+' — '+page.lead.slice(0,150));
        }
      }
      if(input.length) {
        const value=await model(input,{pooling:'mean',normalize:true});
        positions.forEach((offset,i)=>{
          for(let k=0;k<DIMENSIONS;k++)quantized[offset*DIMENSIONS+k]=Math.round(value.data[i*DIMENSIONS+k]*127);
        });
      }
      await file.appendFile(quantized);
      if((from+batch.length)%8192<BATCH)console.log('Embedding '+(from+batch.length)+'/'+pages.length);
    }
  } finally {
    await file.close();await model.dispose();
  }
  await rename(partial,vectorPath);
  return readFile(vectorPath);
}

async function loadPages(dataRoot) {
  const pages=[];
  for await(const page of rows(path.join(dataRoot,'pages.ndjson')))pages.push(page);
  return pages;
}
async function build(dataRoot, output, modelModule, modelCache, previousRoot) {
  const pages=await loadPages(dataRoot);
  const lookup=new Map(pages.map((page,index)=>[page.id,index*DIMENSIONS]));
  const referenceIds=new Set(pages.filter(page=>isReferenceTitle(page.title)).map(page=>page.id));
  const data=await encode(pages,modelModule,modelCache,dataRoot,previousRoot);
  const vectors=new Int8Array(data.buffer,data.byteOffset,data.length);
  const directory=path.join(output,'ko');
  await mkdir(directory,{recursive:true});
  const shards=Array.from({length:SHARDS},()=>[]);
  let documents=0,links=0;
  for await(const [source,edges] of rows(path.join(dataRoot,'links.ndjson'))) {
    const from=lookup.get(source);
    if(from===undefined)continue;
    const unique=new Map();
    for(const [target,mentions,relation] of edges) {
      if(target===source||!lookup.has(target)||referenceIds.has(target))continue;
      const old=unique.get(target);
      unique.set(target,[Math.max(old?.[0]??0,mentions),Math.max(old?.[1]??0,relation)]);
    }
    const buffer=Buffer.allocUnsafe(8+unique.size*5);
    buffer.writeUInt32LE(source,0);buffer.writeUInt32LE(unique.size,4);
    let offset=8;
    const sourcePage=pages[from/DIMENSIONS];
    for(const [target,[mentions,relation]] of unique) {
      const targetOffset=lookup.get(target), definition=definitionEvidence(sourcePage,pages[targetOffset/DIMENSIONS]);
      buffer.writeUInt32LE(target,offset);
      buffer.writeUInt8(scoreEdge(cosineBetween(vectors,from,targetOffset),
        Math.max(mentions,definition),Math.max(relation,definition?2:0)),offset+4);
      offset+=5;
    }
    shards[source%SHARDS].push(buffer);
    documents++;links+=unique.size;
    if(documents%65536===0)console.log('Scored '+documents+' source documents and '+links+' links');
  }
  let bytes=0,files=0;
  for(const [shard,parts] of shards.entries()) {
    if(!parts.length)continue;
    const name=path.join(directory,shard.toString(16).padStart(4,'0')+'.bin');
    const buffer=Buffer.concat(parts);
    await writeFile(name+'.tmp',buffer);await rename(name+'.tmp',name);
    bytes+=buffer.length;files++;
  }
  console.log(JSON.stringify({catalog:pages.length,documents,links,files,bytes}));
}

async function verify(dataRoot, output) {
  const playable=new Set();
  for await(const page of rows(path.join(dataRoot,'pages.ndjson'))) {
    if(!isReferenceTitle(page.title))playable.add(page.id);
  }
  const digest=ids=>{
    const sorted=[...ids].sort((a,b)=>a-b);
    const bytes=Buffer.allocUnsafe(sorted.length*4);
    sorted.forEach((id,index)=>bytes.writeUInt32LE(id,index*4));
    return createHash('sha256').update(bytes).digest('hex');
  };
  const expected=new Map();
  for await(const [source,edges] of rows(path.join(dataRoot,'links.ndjson'))) {
    const targets=new Set(edges.map(row=>row[0]).filter(id=>id!==source&&playable.has(id)));
    expected.set(source,digest(targets));
  }
  const directory=path.join(output,'ko');
  const files=(await readdir(directory)).filter(name=>/^[0-9a-f]{4}\.bin$/.test(name)).sort();
  const artifactsHash=createHash('sha256');
  let bytes=0,largest=0,documents=0,links=0;
  for(const filename of files) {
    const shard=parseInt(filename,16),buffer=await readFile(path.join(directory,filename));
    bytes+=buffer.length;largest=Math.max(largest,buffer.length);
    artifactsHash.update(filename+'\0').update(createHash('sha256').update(buffer).digest());
    for(let offset=0;offset<buffer.length;) {
      const source=buffer.readUInt32LE(offset),count=buffer.readUInt32LE(offset+4);
      if(source%SHARDS!==shard||offset+8+count*5>buffer.length||!expected.has(source)) {
        throw new Error('Unexpected or invalid record for '+source);
      }
      offset+=8;
      const actual=new Set();
      for(let index=0;index<count;index++,offset+=5) {
        const id=buffer.readUInt32LE(offset),score=buffer.readUInt8(offset+4);
        if(actual.has(id)||score>100)throw new Error('Invalid scored link '+source+' → '+id);
        actual.add(id);
      }
      if(digest(actual)!==expected.get(source))throw new Error('Playable links differ for '+source);
      expected.delete(source);documents++;links+=count;
    }
  }
  if(expected.size)throw new Error(expected.size+' source documents have no scored record');
  if(largest>25*1024*1024)throw new Error('Largest shard exceeds 25 MiB');
  console.log(JSON.stringify({documents,links,files:files.length,bytes,largest,missing:0,sha256:artifactsHash.digest('hex')}));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  const [command,...args]=process.argv.slice(2);
  if(command==='sample'&&args.length>1)await collectSample(args.slice(1),args[0]);
  else if(command==='build'&&[4,5].includes(args.length))await build(...args);
  else if(command==='verify'&&args.length===2)await verify(...args);
  else if(command==='embed'&&args.length===3) {
    const [dataRoot,modelModule,modelCache]=args;
    const pages=await loadPages(dataRoot);
    await encode(pages,modelModule,modelCache,dataRoot);
    console.log('Encoded '+pages.length+' documents');
  } else throw new Error('Use sample, embed, build or verify. See docs/wiki-development.md.');
}
