import {getInterest,saveInterest,MEMO_LIMIT} from '../core/interests.js';
import {showChain} from './panel.js';
import {requestRedraw} from '../core/state.js';
// 외계인 정보창의 관심 표시(하트, 단어 이름 오른쪽)와 메모.
// 메모는 자동 저장: 입력 뒤 잠시 있다가, 정보창이 닫힐 때, 다른 외계인으로 바뀔 때, 페이지를 떠날 때 저장한다
// (12/05 정보창 수정 24: 저장 버튼을 빼고 원래 자동 저장으로 되돌림)
const FAILED='메모를 저장하지 못했다. 글자 수와 브라우저 저장 공간을 확인하라.';
const HEART_FAILED='관심 표시를 저장하지 못했다. 브라우저 저장 공간을 확인하라.';   // 기존 하트 저장 실패 문구
let active=null;
export const flushMemo=()=>active?.flush();
export function createMemo({delay=250}={}) {   // 쓰는 즉시에 가깝게 저장해 외계인 위 말풍선·목록이 바로 보인다
  const heart=document.getElementById('heart'),input=document.getElementById('memoText');
  const count=document.getElementById('memoCount'),status=document.getElementById('memoStatus');
  let current=null,timer=null,dirty=false;
  const counter=()=>{count.textContent=`${input.value.length}/${MEMO_LIMIT}`;};
  const paint=value=>{heart.setAttribute('aria-pressed',String(value));heart.textContent=value?'♥':'♡';};
  function flush() {
    clearTimeout(timer);timer=null;
    if(!dirty||!current)return true;
    dirty=false;
    const ok=saveInterest(current,{memo:input.value});
    status.textContent=ok?'':FAILED;
    if(ok){showChain();requestRedraw();}   // 탐험 경로 목록과 외계인 머리 위 말풍선을 바로 고친다
    return ok;
  }
  function show(node) {
    node=node??null;
    if(current?.t===node?.t&&current?.lang===node?.lang)return;
    flush();
    current=node;status.textContent='';
    if(!node)return;
    const value=getInterest(node);paint(value.heart);input.value=value.memo;counter();
  }
  heart.addEventListener('click',()=>{
    if(!current)return;
    const next=!getInterest(current).heart;
    if(saveInterest(current,{heart:next})){paint(next);status.textContent='';showChain();requestRedraw();}   // 외계인 머리 위 하트도 바로
    else status.textContent=HEART_FAILED;
  });
  input.addEventListener('input',()=>{
    counter();dirty=true;clearTimeout(timer);timer=setTimeout(flush,delay);
  });
  globalThis.addEventListener?.('pagehide',flush);
  active={flush};
  return {show,flush,save:flush};
}
