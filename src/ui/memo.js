import {getInterest,saveInterest,MEMO_LIMIT} from '../core/interests.js';
// 외계인 정보창의 관심 표시(하트)와 메모.
// 메모는 [저장] 버튼을 눌러야 저장된다. 누르지 않고 닫거나 떠나면 저장하지 않는다
// (피드백 11/30-4: 저장 버튼이 있어야 내가 쓴 게 저장되는 느낌이 든다. 예전엔 자동 저장)
const FAILED='메모를 저장하지 못했다. 글자 수와 브라우저 저장 공간을 확인하라.';
const HEART_FAILED='관심 표시를 저장하지 못했다. 브라우저 저장 공간을 확인하라.';   // 기존 하트 저장 실패 문구
const SAVED='메모를 저장했다.';
const UNSAVED='저장하지 않은 메모가 있다. [저장]을 눌러야 남는다.';
let active=null;
// 예전 자동 저장 시점(정보창 닫힘·떠남)에서 부르던 함수. 이제는 저장하지 않고 고치던 글만 버린다
export const flushMemo=()=>active?.discard();
export function createMemo() {
  const heart=document.getElementById('heart'),input=document.getElementById('memoText');
  const count=document.getElementById('memoCount'),status=document.getElementById('memoStatus');
  const save=document.getElementById('memoSave');
  let current=null,dirty=false,savedTimer=0;
  const counter=()=>{count.textContent=`${input.value.length}/${MEMO_LIMIT}`;};
  const paint=value=>{heart.setAttribute('aria-pressed',String(value));heart.textContent=value?'♥':'♡';};
  const markOk=on=>status.classList?.toggle?.('ok',on);
  const setDirty=value=>{dirty=value;if(save)save.disabled=!value;markOk(false);};
  function commit() {
    if(!current)return false;
    clearTimeout(savedTimer);
    if(!saveInterest(current,{memo:input.value})){status.textContent=FAILED;return false;}
    setDirty(false);status.textContent=SAVED;markOk(true);
    savedTimer=setTimeout(()=>{if(status.textContent===SAVED)status.textContent='';},2200);
    return true;
  }
  // 저장하지 않은 글은 버리고, 저장된 메모로 되돌린다
  function discard() {
    if(!dirty||!current)return;
    input.value=getInterest(current).memo;counter();setDirty(false);status.textContent='';
  }
  function show(node) {
    node=node??null;
    if(current?.t===node?.t&&current?.lang===node?.lang)return;
    discard();
    current=node;status.textContent='';
    if(!node)return;
    const value=getInterest(node);paint(value.heart);input.value=value.memo;counter();setDirty(false);
  }
  heart.addEventListener('click',()=>{
    if(!current)return;
    const next=!getInterest(current).heart;
    if(saveInterest(current,{heart:next})){paint(next);status.textContent='';}
    else status.textContent=HEART_FAILED;
  });
  input.addEventListener('input',()=>{
    counter();
    const changed=Boolean(current)&&input.value!==getInterest(current).memo;
    setDirty(changed);status.textContent=changed?UNSAVED:'';
  });
  save?.addEventListener('click',commit);
  // Ctrl/⌘+Enter로도 저장
  input.addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();commit();}});
  active={discard};
  return {show,save:commit,discard,flush:discard};
}
