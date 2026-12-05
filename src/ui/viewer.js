import {wikiURL,wikiEmbedURL,imageSearchURL} from '../content/result-links.js';
import {allImages} from '../content/images.js';

// 정보창 옆(화면 오른쪽)에 뜨는 보기 창. 위키백과 원문 또는 이미지 격자 중 하나만 보여 주고, 바꾸면 교체한다.
const $=id=>document.getElementById(id);
export function createViewer({onChange=()=>{}}={}) {
  const box=$('viewer'),titleEl=$('viewerTitle'),closeEl=$('viewerClose'),frame=$('wikiFrame'),grid=$('imageGrid');
  const note=$('viewerNote'),external=$('viewerExternal');
  const cache=new Map();   // 문서별 이미지 목록. 실패하면 지워서 다음에 다시 받는다
  let kind=null,node=null,token=0,opener=null;
  // 정보창이 열리면 원문을 숨긴 채 미리 불러 둔다. 버튼을 누르면 보여 주기만 하므로 기다리지 않는다 (피드백 11/30-3)
  let preloaded=null;
  const keyOf=n=>n.lang+':'+n.t;
  function loadImages(n) {
    const key=keyOf(n);
    if(!cache.has(key)){const p=allImages(n.lang,n.t);cache.set(key,p);p.catch(()=>cache.delete(key));}
    return cache.get(key);
  }
  function prefetch(n) {
    if(!n)return;
    if(preloaded!==keyOf(n)){preloaded=keyOf(n);frame.src=wikiEmbedURL(n);}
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
  function open(next,n,from) {
    token++;kind=next;node=n;opener=from??null;
    frame.hidden=true;grid.replaceChildren();grid.hidden=true;say('');
    box.hidden=false;
    if(next==='wiki') {
      titleEl.textContent='위키백과 원문';
      if(preloaded!==keyOf(n)){preloaded=keyOf(n);frame.src=wikiEmbedURL(n);}   // 미리 불러 둔 문서면 그대로 보여 준다
      frame.hidden=false;
      external.textContent='새 탭으로 열기';external.href=wikiURL(n);
    } else {
      titleEl.textContent='이미지';frame.hidden=true;
      external.textContent='구글 이미지';external.href=imageSearchURL(n);
      showImages(n);
    }
    box.setAttribute('aria-label',`${n.t} ${titleEl.textContent}`);
    onChange(kind);
  }
  function close(returnFocus=false) {
    if(!kind)return;
    const from=opener;
    token++;kind=node=opener=null;box.hidden=true;frame.hidden=true;grid.replaceChildren();grid.hidden=true;say('');   // 미리 불러 둔 원문은 남겨 둔다
    onChange(null);
    if(returnFocus)from?.focus();
  }
  // 같은 종류를 다시 누르면 닫고, 다른 종류를 누르면 교체한다
  function toggle(next,n,from) {
    if(kind===next&&node.t===n.t&&node.lang===n.lang)close(true);else open(next,n,from);
  }
  closeEl.addEventListener('click',()=>close(true));
  return {toggle,close,prefetch,get kind(){return kind;}};
}
