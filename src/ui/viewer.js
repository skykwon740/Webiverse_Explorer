import {wikiEmbedURL,imageSearchURL} from '../content/result-links.js';
import {allImages} from '../content/images.js';

// 정보창 옆(오른쪽)에 뜨는 이미지 창. 위키백과 원문은 정보창 안(#wikiFrame)에 늘 열려 있다 (12/05 정보창 수정)
const $=id=>document.getElementById(id);
export function createViewer({onChange=()=>{}}={}) {
  const box=$('viewer'),titleEl=$('viewerTitle'),closeEl=$('viewerClose'),frame=$('wikiFrame'),grid=$('imageGrid');
  const note=$('viewerNote'),external=$('viewerExternal');
  const cache=new Map();   // 문서별 이미지 목록. 실패하면 지워서 다음에 다시 받는다
  let kind=null,node=null,token=0,opener=null,loaded=null;
  const keyOf=n=>n.lang+':'+n.t;
  function loadImages(n) {
    const key=keyOf(n);
    if(!cache.has(key)){const p=allImages(n.lang,n.t);cache.set(key,p);p.catch(()=>cache.delete(key));}
    return cache.get(key);
  }
  // 정보창이 열리면 원문을 정보창 안에 띄우고, 이미지 목록도 미리 받아 둔다
  function prefetch(n) {
    if(!n)return;
    if(loaded!==keyOf(n)){loaded=keyOf(n);frame.src=wikiEmbedURL(n);}
    loadImages(n).catch(()=>{});
  }
  function say(text){note.textContent=text;note.hidden=!text;}
  async function showImages(n) {
    const mine=token;
    say('이미지를 불러오는 중…');
    try {
      const list=await loadImages(n);
      if(mine!==token)return;
      grid.replaceChildren(...list.map(image=>{
        const item=document.createElement('li'),img=document.createElement('img');
        img.src=image.src;img.alt=image.alt;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
        item.append(img);return item;
      }));
      grid.hidden=!list.length;say(list.length?'':'이 문서에서 보여 줄 이미지를 찾지 못했다. 구글 이미지에서 추가 검색 가능');
    } catch {
      if(mine===token)say('이미지를 불러오지 못했다. 연결 확인 후 이미지 창을 다시 열면 재시도할 수 있다.');
    }
  }
  function open(n,from) {
    token++;kind='images';node=n;opener=from??null;
    grid.replaceChildren();grid.hidden=true;say('');
    box.hidden=false;titleEl.textContent='이미지';
    external.textContent='구글 이미지';external.href=imageSearchURL(n);
    showImages(n);
    box.setAttribute('aria-label',`${n.t} 이미지`);
    onChange(kind);
  }
  function close(returnFocus=false) {
    if(!kind)return;
    const from=opener;
    token++;kind=node=opener=null;box.hidden=true;grid.replaceChildren();grid.hidden=true;say('');
    onChange(null);
    if(returnFocus)from?.focus();
  }
  // 다시 누르면 닫는다
  function toggle(n,from) {
    if(kind&&node.t===n.t&&node.lang===n.lang)close(true);else open(n,from);
  }
  closeEl.addEventListener('click',()=>close(true));
  return {open,toggle,close,prefetch,get kind(){return kind;}};
}
