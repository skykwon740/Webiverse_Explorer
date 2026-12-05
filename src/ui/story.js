import {state,visitCurrent} from '../core/state.js';
import {story as fetchStory,familyPool,familyPageId,family} from '../content/wikipedia.js';
import {loadFamilyScores} from '../content/family-scores.js';

// 정보창: 첫 문장, 대표 이미지, 원문·이미지 버튼, 관심·메모 자리.
// 이동 조작(“단어”의 가족들 3칸)은 정보창과 따로 #familyPanel에 둔다. 열 때와 ↻를 누를 때마다 가족을 새로 뽑는다.
const $=id=>document.getElementById(id);
const storyEl=$('story'),familyEl=$('familyPanel'),imageEl=$('storyImage'),ruleEl=$('familyRule'),summaryEl=$('storySummary'),guideEl=$('familyGuide'),listEl=$('familyBoxes');
const titleEl=$('familyTitle'),rerollEl=$('familyReroll'),retryEl=$('storyRetry');
const keyOf=n=>n.lang+':'+n.t;
const FAMILY_FAILED='가족을 불러오지 못했다. 연결을 확인하고 다시 불러오기를 눌러라.';

export function createStory({onChoose,onFirstContact,onToggle,planFamily,onPreview}) {
  const stories=new Map(),pools=new Map(),shown=new Map();
  let node=null,token=0,familyToken=0,previewed=null;
  function clearPreview() {
    previewed=null;
    onPreview?.(null);
  }
  // 같은 문서는 한 번만 받아 두고, 실패하면 다음에 다시 받는다
  function cached(map,key,load) {
    if(!map.has(key)){const p=load();map.set(key,p);p.catch(()=>map.delete(key));}
    return map.get(key);
  }
  async function candidates(n) {
    const key=keyOf(n),last=shown.get(key)??[];
    if(n.lang==='ko')await cached(stories,key,()=>fetchStory(n.lang,n.t)).catch(()=>null);
    const scores=await loadFamilyScores(n.lang,familyPageId(n.lang,n.t));
    const scoredPool=scores.size?[...scores.keys()]:null;
    const pool=scoredPool??await cached(pools,key,()=>familyPool(n.lang,n.t));
    const exclude=state.nodes.filter(m=>m.lang===n.lang).map(m=>m.t);
    const list=await family(n.lang,pool,{exclude,avoid:last.map(c=>c.t),avoidIds:last.map(c=>c.pageId)});
    return list.map(candidate=>({...candidate,score:scores.get(candidate.pageId)}));
  }
  function showFamily(from,list) {
    const reserved=new Set();
    listEl.replaceChildren(...list.map((c,i)=>{
      const item=document.createElement('li'),button=document.createElement('button');
      const title=document.createElement('span'),line=document.createElement('small');
      let plan=planFamily?.(from,c,reserved);
      button.type='button';button.className='family-card';title.textContent=c.t;
      button.append(title);
      if(plan?.path.length) {
        reserved.add(plan.path.at(-1));
        const distance=document.createElement('span');distance.className='family-distance';
        if(Number.isInteger(plan.score))distance.title='관련도 '+plan.score+'%';
        distance.textContent=`${plan.path.length} km`;button.append(distance);
        const preview=()=>{
          if(node!==from||state.busy||previewed===button)return;
          // The panel grows with the loaded cards and the focused description. Use the bounds now.
          const oldTarget=plan.path.at(-1);
          reserved.delete(oldTarget);
          const visiblePlan=planFamily(from,c,reserved);
          if(visiblePlan?.path.length===plan.path.length)plan=visiblePlan;
          reserved.add(plan.path.at(-1));
          previewed=button;
          onPreview?.(plan);
        };
        button.addEventListener('mouseenter',preview);
        button.addEventListener('focus',preview);
        const clear=()=>{if(previewed===button&&!button.matches(':hover,:focus-visible'))clearPreview();};
        button.addEventListener('mouseleave',clear);
        button.addEventListener('blur',clear);
      }
      // 설명은 마우스를 올리거나 키보드로 고른 카드에서만 한 줄로 보인다
      if(c.d){line.id=`familyLine${i}`;line.textContent=c.d;button.setAttribute('aria-describedby',line.id);button.append(line);}
      button.addEventListener('click',()=>{
        if(node!==from||state.busy)return;
        clearPreview();onChoose(from,c,plan);
      });
      item.append(button);return item;
    }));
    guideEl.textContent=list.length?'':'새로 만날 가족을 찾지 못했다. 다른 관심사로 출발하라.';
  }
  // 가족만 다시 뽑는다. 요약은 건드리지 않는다
  async function loadFamily(n) {
    const mine=++familyToken,key=keyOf(n);
    clearPreview();
    retryEl.hidden=true;rerollEl.disabled=true;listEl.replaceChildren();guideEl.textContent='가족을 찾는 중…';
    try {
      const list=await candidates(n);
      if(mine!==familyToken)return;
      shown.set(key,list);showFamily(n,list);
    } catch {
      if(mine===familyToken){guideEl.textContent=FAMILY_FAILED;retryEl.hidden=false;}
    } finally {
      if(mine===familyToken)rerollEl.disabled=false;
    }
  }
  async function load(n) {
    const mine=++token,key=keyOf(n);
    retryEl.hidden=true;showImage(null);
    summaryEl.textContent='이야기를 듣는 중…';
    const summary=cached(stories,key,()=>fetchStory(n.lang,n.t)).then(s=>{
      if(mine!==token)return;
      summaryEl.textContent=!s?'위키백과에서 이 문서를 찾지 못했다.'
        :s.summary||'요약이 없는 문서다.';
      showImage(s?.image,n.t);
    },()=>{if(mine===token){summaryEl.textContent='이야기를 불러오지 못했다. 다시 불러오기를 눌러라.';retryEl.hidden=false;}});
    await Promise.all([summary,loadFamily(n)]);
  }
  // 대표 이미지 하나. 없거나 못 받으면 자리를 비운다
  function showImage(src,word='') {
    imageEl.hidden=!src;
    if(src){imageEl.onerror=()=>{imageEl.hidden=true;};imageEl.alt=`${word} 대표 이미지`;imageEl.src=src;}
    else imageEl.removeAttribute?.('src');
  }
  function open(n) {
    if(node)return;
    node=n;titleEl.textContent=`“${n.t}”의 가족들`;
    ruleEl.textContent='위키백과 문서 속 링크된 단어들 중 무작위로 고른 3개이다.\n만나고 싶은 단어를 선택하라.';   // 줄바꿈은 CSS pre-line
    storyEl.hidden=false;familyEl.hidden=false;onToggle(true);
    // 처음 열면 만난 외계인이 된다 (문서당 1회, 사용자 결정 2026-11-21). 저장된 깃발로 판단한다
    if(visitCurrent())onFirstContact?.(n);
    load(n);
  }
  function close() {
    if(!node)return;
    clearPreview();
    node=null;token++;familyToken++;storyEl.hidden=true;familyEl.hidden=true;onToggle(false);
  }
  rerollEl.addEventListener('click',()=>{if(node&&!state.busy)loadFamily(node);});
  retryEl.addEventListener('click',()=>{if(node)load(node);});
  return {open,close,get node(){return node;}};
}
