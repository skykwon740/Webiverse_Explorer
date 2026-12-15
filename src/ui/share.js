// 행성계 공유: 링크(#galaxy=...)로 내보내고 불러오기, QR 그림. 주소창(location·history)과 QR 스크립트를 다루므로 ui 층에 둔다.
function base64url(bytes) {
  let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function fromBase64url(value) {
  const raw=value.replace(/-/g,'+').replace(/_/g,'/'),binary=atob(raw+'='.repeat((4-raw.length%4)%4));
  return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
async function transform(bytes,kind) {
  const Constructor=kind==='compress'?globalThis.CompressionStream:globalThis.DecompressionStream;
  if(!Constructor)return bytes;
  const stream=new Blob([bytes]).stream().pipeThrough(new Constructor('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function appEntries(storage) {
  const entries=[];
  for(let i=0;i<(storage?.length??0);i++) {
    const key=storage.key(i);
    if(!key||(!key.startsWith('umm.')&&!key.startsWith('webglobe')))continue;
    const value=storage.getItem(key);
    if(/^webglobe3@\d+$/.test(key)) {
      try {
        const s=JSON.parse(value);if(typeof s?.c!=='string'){entries.push([key,value]);continue;}
        const journeys=Array.isArray(s.j)?s.j:[];
        const compact={_umm:1,c:[s.c.length,[...s.c].flatMap((type,index)=>type==='0'?[]:[[index,+type]])],
          n:(s.n??[]).map(n=>[n.t,n.lang,n.lat,n.lon,n.awakened?1:0]),r:s.r??[],t:s.t??[],h:s.h??-1,g:s.g??[],
          j:journeys.map(j=>[j.start,j.color,j.trip??[]])};
        if(journeys.length>1) {
          compact.cr=(s.cr??[]).flatMap((root,index)=>Number.isInteger(root)&&root>=0?[[index,root]]:[]);
          compact.cs=(s.cs??[]).flatMap((roots,index)=>Array.isArray(roots)&&roots.length>1?[[index,roots]]:[]);
        }
        entries.push([key,JSON.stringify(compact)]);
      } catch { entries.push([key,value]); }
    } else entries.push([key,value]);
  }
  return entries;
}
export async function makeShareUrl(storage=globalThis.localStorage) {
  const bytes=new TextEncoder().encode(JSON.stringify({v:1,entries:appEntries(storage)}));
  const payload=base64url(await transform(bytes,'compress'));
  // Deployed module location tracks the Pages project path if the repository is renamed.
  // Local previews instead point at the public app so the copied link isn't a localhost URL.
  const local=location.protocol==='file:'||/^(localhost|127(?:\.\d{1,3}){1,3}|\[::1\])$/.test(location.hostname);
  const url=local?new URL('https://skykwon740.github.io/Webiverse_Explorer/'):new URL('../../',import.meta.url);
  url.hash=`galaxy=${payload}`;return url.href;
}
export async function restoreSharedGalaxy(storage=globalThis.localStorage) {
  const match=location.hash.match(/^#galaxy=([A-Za-z0-9_-]+)$/);if(!match)return false;
  try {
    const decoded=await transform(fromBase64url(match[1]),'decompress'),snapshot=JSON.parse(new TextDecoder().decode(decoded));
    if(snapshot?.v!==1||!Array.isArray(snapshot.entries))return false;
    for(const [key,value] of snapshot.entries)if(typeof key==='string'&&typeof value==='string') {
      let restored=value;
      if(/^webglobe3@\d+$/.test(key))try {
        const packed=JSON.parse(value);
        if(packed?._umm===1) {
          const [length,painted]=packed.c,cells=Array(length).fill('0');
          for(const [index,type] of painted)if(Number.isInteger(index)&&index>=0&&index<length&&Number.isInteger(type))cells[index]=String(type);
          const roots=Array(length).fill(-1),sets=Array(length);
          if((packed.j??[]).length===1)cells.forEach((type,index)=>{if(+type>=1)roots[index]=0;});
          for(const [index,root] of packed.cr??[])if(index>=0&&index<length)roots[index]=root;
          for(const [index,value] of packed.cs??[])if(index>=0&&index<length)sets[index]=value;
          const nodes=(packed.n??[]).map(([t,lang,lat,lon,awakened])=>({t,lang,lat,lon,...(awakened?{awakened:true}:{})}));
          restored=JSON.stringify({c:cells.join(''),n:nodes,r:packed.r,t:packed.t,h:packed.h,g:packed.g,cr:roots,cs:sets,j:(packed.j??[]).map(([start,color,trip])=>({start,color,trip}))});
        }
      } catch {}
      storage?.setItem(key,restored);
    }
    history.replaceState(null,'',location.pathname+location.search);return true;
  } catch {return false;}
}
let qrLibrary;
async function loadQrLibrary() {
  if(globalThis.QRCode)return globalThis.QRCode;
  if(!qrLibrary)qrLibrary=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';script.async=true;
    script.onload=()=>globalThis.QRCode?resolve(globalThis.QRCode):reject(new Error('QR library unavailable'));
    script.onerror=()=>reject(new Error('QR library could not load'));document.head.append(script);
  });
  return qrLibrary;
}
export async function renderQr(element,value) {
  const QRCode=await loadQrLibrary();element.replaceChildren();
  const size=Math.min(640,Math.max(216,Math.ceil(216*Math.sqrt(value.length/400))));
  element.style.setProperty('--qr-size',`${size}px`);
  try {
    new QRCode(element,{text:value,width:size,height:size,colorDark:'#16161c',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.L});
  } catch(error) {
    element.replaceChildren();
    if(/code length overflow/i.test(String(error?.message))) {
      const capacityError=new Error('QR payload exceeds the capacity of one code');
      capacityError.code='QR_CAPACITY';
      throw capacityError;
    }
    throw error;
  }
}
