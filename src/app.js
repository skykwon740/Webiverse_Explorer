import {state,load,initializeWalker,tickAnimation,nextWalkStep,requestRedraw,consumeRedraw,updateNodeDescription,flushMovementSave,stopSaving} from './core/state.js';
import {resize,render,project,pose,PX,setFamilyPreview} from './world/renderer.js';
import {initializeCamera,focusCamera,followWalker,tickCamera,resumeTracking} from './world/camera.js';
import {createNavigation} from './world/navigation.js';
import {bindInput} from './world/input.js';
import {nodeCell,cellVec} from './core/grid.js';
import {loadInterests} from './core/interests.js';
import {createMemo} from './ui/memo.js';
import {createJourney} from './journey.js';
import {createResults,drawLabels,hideResults} from './ui/results.js';
import {describe} from './content/wikipedia.js';
import {showChain,setStatus,setJourneyBusy,bindSearch,bindRouteList} from './ui/panel.js';
import {emit} from './core/events.js';
import {createMission} from './ui/mission.js';
import {createFootsteps} from './ui/sound.js';
import {setPlanet,createPlanet,renamePlanet,currentPlanet,planetByName,removePlanet} from './core/planets.js';
import {createHome} from './ui/home.js';
import {floatText} from './ui/float-text.js';
import {legPoints} from './core/ranks.js';
import {restoreSharedGalaxy} from './ui/share.js';

// 행성계(홈화면) ↔ 행성. 주소의 ?planet=번호 가 열린 행성이면 그 행성을 탐험하고, 아니면 행성계를 보여 준다.
// 탐험을 마치면 다시 행성계로 돌아온다 (팀 결정: 홈화면이 마지막 화면으로 이어지는 수미상관 구조)
const store=(()=>{try{return localStorage;}catch{return null;}})();
const idleWarning=document.createElement('aside');
idleWarning.id='idle-warning';idleWarning.hidden=true;idleWarning.setAttribute('role','status');idleWarning.setAttribute('aria-live','assertive');
idleWarning.innerHTML='<div class="idle-warning-card"><strong>10초 후 행성계가 초기화됩니다</strong><p>활동이 없어 곧 초기 화면으로 돌아갑니다.<br>초기화를 원하지 않으면 마우스를 움직여 주세요.</p><span class="idle-count"><b>10</b>초</span></div>';
document.body.append(idleWarning);
function planetUrl(id,mode='') {
  const url=new URL(location.href);
  url.search='';
  if(id)url.searchParams.set('planet',id);else url.searchParams.delete('planet');
  if(mode)url.searchParams.set(mode,'');
  return url.href;
}
function resetApp() {
  stopSaving();   // 지운 뒤 페이지를 떠나며 지구본이 다시 저장되지 않게
  try { for(let i=(store?.length??0)-1;i>=0;i--){const key=store.key(i);if(key&&(key.startsWith('umm.')||key.startsWith('webglobe')))store.removeItem(key);} } catch {}
  location.assign(planetUrl(null));
}
let idleTimer,countdownTimer;
function installIdleReset() {
  const counter=idleWarning.querySelector('.idle-count b');
  function warn() {
    let remaining=10;idleWarning.hidden=false;counter.textContent=String(remaining);
    countdownTimer=setInterval(()=>{
      remaining-=1;
      if(remaining<=0){clearInterval(countdownTimer);resetApp();return;}
      counter.textContent=String(remaining);
      idleWarning.querySelector('.idle-warning-card > strong').textContent=`${remaining}초 후 행성계가 초기화됩니다`;
    },1000);
  }
  const reset=()=>{
    clearTimeout(idleTimer);clearInterval(countdownTimer);idleWarning.hidden=true;
    idleWarning.querySelector('.idle-warning-card > strong').textContent='10초 후 행성계가 초기화됩니다';
    counter.textContent='10';idleTimer=setTimeout(warn,50_000);
  };
  ['pointerdown','pointermove','keydown','touchstart','wheel'].forEach(type=>addEventListener(type,reset,{passive:true}));reset();
}
await restoreSharedGalaxy(store);
installIdleReset();
const params=new URLSearchParams(location.search),asked=Number(params.get('planet'));
try {
if(params.has('new')) {
  const draft=createPlanet('',store);
  if(draft&&setPlanet(draft.id,store))startGame({draft:true});
  else createHome({storage:store,onEnter:id=>location.assign(planetUrl(id)),onCreate:()=>location.assign(planetUrl(null,'new')),onReset:resetApp});
} else if(setPlanet(asked,store)) {
  startGame({initialQuery:params.get('start')||''});
} else createHome({storage:store,onEnter:id=>location.assign(planetUrl(id)),onCreate:()=>location.assign(planetUrl(null,'new')),onReset:resetApp});
} finally {document.documentElement.classList.add('booted');}   // 화면이 정해졌으니 보인다 (base.css의 html:not(.booted)). 오류가 나도 빈 화면으로 남지 않게

function startGame({draft=false,initialQuery=''}={}) {
  load();
  loadInterests();
  const memo=createMemo();
  let next=null;   // 가족을 고른 뒤 걸어가야 할 외계인
  // 오른쪽 패널의 자동 이동 토글. 저장이 막힌 브라우저에서도 기본값(켜짐)으로 동작한다
  function bindToggle(id,key) {
    const input=document.getElementById(id);
    try{const saved=localStorage.getItem(key);if(saved==='on'||saved==='off')input.checked=saved==='on';}catch{}
    input.addEventListener('change',()=>{try{localStorage.setItem(key,input.checked?'on':'off');}catch{}});
    return input;
  }
  const autoMove=bindToggle('autoMove','umm.autoMove');
  // 이동할 때 발걸음 소리 (사용자 결정 11/25: 끄기 토글 없이 항상)
  const footsteps=createFootsteps({enabled:true});
  const results=createResults({
    async onChoose(from,family,plan) {
      const node=await journey.extend(family.t,from.lang,family.d,plan);
      if(!node)return;
      next=node;
      navigation.approach(node,autoMove.checked);
    },
    planFamily(from,family,reserved) {
      const blocked=['resultActions','familyPanel','viewer','side','top'].map(id=>document.getElementById(id)).filter(e=>e&&!e.hidden).map(e=>e.getBoundingClientRect());
      const visible=cell=>{
        const point=project(cellVec(cell));
        if(!point)return false;
        const x=point.x*PX,y=point.y*PX;
        return x>=8&&x<=innerWidth-8&&y>=8&&y<=innerHeight-8&&
          !blocked.some(rect=>x>=rect.left-8&&x<=rect.right+8&&y>=rect.top-8&&y<=rect.bottom+8);
      };
      return navigation.planFamily(from,family,reserved,visible);
    },
    onPreview:setFamilyPreview,
    onFirstContact:node=>emit('contact',node),
  });
  function arrive() {
    results.arrive();
    memo.show(state.nodes.find(n=>nodeCell(n)===state.here));
    if(next&&nodeCell(next)===state.here) {
      const here=state.nodes.find(node=>nodeCell(node)===state.here),leg=here?.familyLeg;
      next=null;
      setStatus('');   // '새 타일 N칸을 밝혔다.' 안내는 뺐다 (2026-12-05, 밝힌 칸 수는 상단 막대에 보인다)
      // 대신 캐릭터 머리 위에 '+N칸'이 떠올랐다 사라진다 (이번 이동으로 새로 밝힌 칸)
      if(leg?.done) {
        const cell=state.here;
        const above=lift=>()=>{
          const p=project(cellVec(cell));if(!p)return null;
          const f=pose(p,here),reach=f.head+8;return {x:(f.bx+f.ux*reach)*PX,y:(f.by+f.uy*reach)*PX-lift};
        };
        if(leg.revealed)floatText(`+${leg.revealed}칸`,above(0));
        // 이번에 고른 단어까지 거리 10칸마다 승급 가산점 1점: 받으면 '+N칸' 위에 '승급 가산점 +N점'도 띄운다
        const bonus=legPoints(leg);
        if(bonus>0)floatText(`승급 가산점 +${bonus}점`,above(leg.revealed?26:0),{kind:'bonus'});   // 새 칸이 없어도 거리만큼은 받는다
      }
    }
    emit('arrive');
  }
  const journey=createJourney({
    onStart(){memo.show(null);hideResults();setStatus();setJourneyBusy(true);next=null;emit('journeyStart');},
    onChange:showChain,onFocus:focusCamera,onArrive:arrive,
    onMessage(message){setStatus(message);emit('journeyMessage',message);},
    // 출발이 실패해 캐릭터가 원래 외계인 앞으로 돌아와도 하트·메모가 그 외계인에 다시 이어지게 한다
    onFinish(){setJourneyBusy(false);memo.show(state.nodes.find(n=>nodeCell(n)===state.here));emit('journeyEnd');},
  });
  const mission=createMission({startJourney:startNewPlanet,onHome:()=>location.assign(planetUrl(null))});
  const navigation=createNavigation({project,onArrive(){footsteps.step();arrive();},onMessage:setStatus});
  // 서 있는 외계인을 클릭하면 이야기 창을 연다. 다른 곳은 원래대로 걸어간다.
  bindInput({walkTo:cell=>results.isAlienHere(cell)?results.openStory():navigation.walkTo(cell)});
  // 루트 목록의 단어 → 그 외계인에게 걸어간다(다른 섬이어도). 여정을 만드는 중에는 무시한다.
  bindRouteList(index=>{const node=state.nodes[index];if(node&&!state.busy)navigation.walkTo(nodeCell(node));});
  const followEl=document.getElementById('follow'),sideEl=document.getElementById('side'),topEl=document.getElementById('top');
  // 오른쪽 패널은 상단 바가 끝나는 곳에서 시작한다 (상단 바 높이가 바뀌어도 패널 위쪽이 가려지지 않게)
  const syncTopHeight=()=>document.documentElement.style.setProperty('--top-h',topEl.offsetHeight+'px');
  syncTopHeight();if(typeof ResizeObserver==='function')new ResizeObserver(syncTopHeight).observe(topEl);
  followEl.addEventListener('click',()=>{if(state.walker)resumeTracking(state.walker);});
  // '캐릭터로 돌아가기'는 캐릭터가 지구 뒤편이거나 보이는 영역(상단 바·오른쪽 패널 제외) 밖일 때만 보인다
  function updateFollow() {
    let out=false;
    if(state.walker) {
      const p=project(state.walker);
      out=!p||p.x*PX<0||p.x*PX>innerWidth-sideEl.offsetWidth||p.y*PX<topEl.offsetHeight||p.y*PX>innerHeight;
    }
    if(followEl.hidden===out)followEl.hidden=!out;
  }
  // 다른 창에서 행성계를 초기화하면(자리 비움 초기화 포함) 열어 둔 행성이 저장에서 사라진다. 그대로 두면 다음 그리기에서 멈춰
  // 걷기가 안 되고 지운 지구본을 다시 저장하므로, 이 창도 저장을 멈추고 행성계로 돌아간다 (사용자 신고 2026-12-07)
  addEventListener('storage',()=>{if(!currentPlanet()){stopSaving();location.assign(planetUrl(null));}});
  addEventListener('pagehide',flushMovementSave);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushMovementSave();});
  bindSearch(startNewPlanet);
  if(initialQuery)setTimeout(()=>journey.run(initialQuery,new URLSearchParams(location.search).get('lang')||(/[ㄱ-ㅎ가-힣]/.test(initialQuery)?'ko':'en')),0);
  function frame(time) {
    const {follow,canStep}=tickAnimation(time);
    if(follow)followWalker(follow);
    if(canStep) {
      const step=nextWalkStep();if(step!==undefined)navigation.step(step);
    }
    if(tickCamera(time))requestRedraw();
    if(consumeRedraw()){render(time,drawLabels);updateFollow();}
    mission.tick(time);
    requestAnimationFrame(frame);
  }
  // 숨겨진 창에서 열리면 크기가 0이라 지구를 그릴 수 없다. 창에 크기가 생기면 그때 시작한다.
  function start() {
    resize();initializeWalker();initializeCamera(state.walker);requestAnimationFrame(frame);
  }
  if(innerWidth&&innerHeight)start();
  else addEventListener('resize',function waitForSize() {
    if(innerWidth&&innerHeight){removeEventListener('resize',waitForSize);start();}
  });
  arrive();
  state.trip.forEach(async index=>{
    const node=state.nodes[index];
    if(!node.d){updateNodeDescription(index,await describe(node.lang,node.t));showChain();}
  });

  async function startNewPlanet(query,lang) {
    const word=String(query||'').trim();if(!word)return;
    lang=lang||(/[ㄱ-ㅎ가-힣]/.test(word)?'ko':'en');
    // 이미 행성이 있는 단어면 새로 만들지 않고 그 행성으로 간다 (같은 단어 행성이 두 개 생기던 오류)
    const existing=planetByName(word,store);
    if(existing) {
      if(draft)removePlanet(currentPlanet().id,store);   // 방금 만든 이름 없는 초안은 지운다
      location.assign(planetUrl(existing.id));return;
    }
    if(draft) {
      draft=false;renamePlanet(currentPlanet().id,word,store);
      return journey.run(word,lang);
    }
    const made=createPlanet(word,store);if(!made)return;
    const url=new URL(planetUrl(made.id));url.searchParams.set('start',word);url.searchParams.set('lang',lang);
    location.assign(url.href);
  }
}
