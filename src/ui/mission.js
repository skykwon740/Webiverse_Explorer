// D 트랙 진입점: 튜토리얼 · 진행도/계급 · 결과 화면 · 떠돌이 외계인을 묶어 app.js에 하나로 연결한다.
import {state,requestRedraw} from '../core/state.js';
import {on,emit} from '../core/events.js';
import {loadProgress,progress,currentRankScore,markMet,markWanderer} from '../core/progress.js';
import {rankOf} from '../core/ranks.js';
import {currentPlanet,nextPlanet} from '../core/planets.js';
import {createRadio,fontsReady} from './radio.js';
import {createTutorial} from './tutorial.js';
import {createEnding} from './ending.js';
import {createWanderer} from './wanderer.js';
import {createGauge} from './gauge.js';
import {createCollection} from './collection.js';
import {createPromotion} from './promotion.js';

export function createMission({startJourney,onHome}) {
  loadProgress();
  const demo=new URLSearchParams(location.search).has('demo');   // ?demo → 떠돌이가 자주 나타남 (발표용)
  const radio=createRadio();
  const gauge=createGauge();
  const promotion=createPromotion();
  createCollection();
  const ending=createEnding({onReplayTutorial:()=>begin(),onHome});
  const tutorial=createTutorial({radio,onFinish(first){emit('tutorialDone');announce(first?-1:undefined);}});

  let lastRank=rankOf(currentRankScore()).index;
  function announce(prev=lastRank) {
    const r=rankOf(currentRankScore());gauge.update();
    if(r.index!==lastRank)requestRedraw();   // 헬멧 색·따라다니는 작은 외계인이 계급을 따른다
    // 최고 계급이 되면 다음 행성이 열린다 (사용자 결정 2026-11-25). 안내 문장은 AI 초안 — 워딩 담당 확인
    const unlocked=!r.next&&nextPlanet(currentPlanet().id);   // 마지막 행성이면 null → 새 행성을 만들 수 있다고 알린다
    // 승진: 배너 + 효과음 + 따라오는 외계인 말풍선 (피드백 11/30-7). 튜토리얼 무전 창과 구별된다
    if(r.index>prev&&r.index>0&&!tutorial.isRunning())
      promotion.celebrate(r.rank,r.index,[
        r.next?`다음 계급 ${r.next.name}까지 ${r.left}점`:'최고 계급 달성! 탐험은 계속할 수 있다.',
        unlocked?`${unlocked.name}이 열렸다. 탐험을 마치면 행성계에서 갈 수 있다.`
          :!r.next?'행성계에서 [+ 새 행성]으로 새 행성을 만들 수 있다.':'']);
    lastRank=r.index;
  }
  function meet(t,lang){if(markMet(t,lang))announce();}

  // 만난 외계인 = 정보창을 처음 연(첫 접촉) 외계인 (C 트랙의 첫 접촉, 문서당 1회)
  on('contact',node=>{if(node)meet(node.t,node.lang);});

  const wanderer=createWanderer({
    demo,
    // 승진 통보 같은 무전이 떠 있는 동안에는 나타나지 않는다
    canAppear:()=>progress().tutorial&&!tutorial.isRunning()&&!state.busy&&!radio.isOpen(),
    onMeet:(t,lang)=>{markWanderer(t,lang);meet(t,lang);},
    onFollow:(t,lang)=>{const q=document.getElementById('q');if(q)q.value=t;startJourney(t,lang);},
  });

  function tick(time){radio.tick();wanderer.tick(time);ending.tick();promotion.tick();}
  // 임무 브리핑 창 없이 바로 무전 대사로 시작한다 (팀 결정). briefing.js는 쓰지 않는다
  function begin() {
    if(tutorial.isRunning()||state.busy)return;
    tutorial.start();
  }
  // 처음 접속 → 튜토리얼. 글꼴과 화면 배치가 자리 잡은 뒤에 연다 (피드백 11/30-1: 새로고침하면 무전 창이 내려갔다 올라옴)
  if(!progress().tutorial)fontsReady().then(()=>setTimeout(begin,400));
  return {tick,openReport:ending.open,startTutorial:begin,spawnWanderer:wanderer.appear};
}
