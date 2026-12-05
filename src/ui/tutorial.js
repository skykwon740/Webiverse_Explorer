// 무전 창 튜토리얼 (「튜토리얼 계획」 문서). B·C 트랙 기능에 연결되어 있다. 임무 브리핑 창 없이 바로 대사로 시작한다.
//   1/4 입력창 → 첫 외계인  2/4 외계인 앞 도착  3/4 도착하면 정보창이 자동으로 열림 (닫은 뒤엔 외계인 클릭)
//   4/4 정보창 → 가족 3칸(↻로 다시 뽑기) → 고르면 새 외계인이 놓임 → 자동 이동이면 걸어가고, 아니면 클릭해서 이동
import {state} from '../core/state.js';
import {vec,nodeCell} from '../core/grid.js';
import {on,once} from '../core/events.js';
import {setTutorialDone,progress} from '../core/progress.js';
import {project,PX} from '../world/renderer.js';
import {focusCamera} from '../world/camera.js';
import {inputRetryLine} from './tutorial-lines.js';

export const HOOKS={
  input:'#bar',            // 입력 창 + 출발
  window:'#resultActions', // 외계인 앞에 뜨는 정보창
  story:'#story',          // 열린 정보창 본문
  family:'#familyBoxes',   // 가족 3칸
  familyPanel:'#familyPanel', // 정보창과 따로 뜨는 가족 고르기 창
  familyHead:'.family-head', // “단어”의 가족들 제목 + ↻
  familyRule:'#familyRule',  // 위키백과 문서 링크 단어 중 랜덤 3개
  familyGuide:'#familyGuide',
  autoMove:'#autoMove',    // 오른쪽 패널의 자동 이동 토글
};

const SKIP=Symbol('skip');
// 저절로 넘어가는 짧은 알림 뒤에 기다리는 시간(ms)
export const READ_PAUSE=1400;
const $=s=>document.querySelector(s);
const visible=s=>{const e=$(s);return Boolean(e&&!e.hidden);};

export function createTutorial({radio,onFinish,pause=READ_PAUSE}) {
  let running=false,skipped=null;
  const guard=promise=>Promise.race([promise,skipped.promise]);
  const sleep=ms=>guard(new Promise(r=>setTimeout(r,ms)));
  async function until(test) { while(!test())await sleep(150); }

  const nodeHere=()=>state.nodes.find(n=>nodeCell(n)===state.here)??null;
  const screen=node=>{const p=project(vec(node.lat,node.lon));return p&&[p.x*PX,p.y*PX];};
  // a hole around the given points (+ optional element), so the alien, the path and the window are lit together
  function around(getPoints,selector) {
    return ()=>{
      const pts=getPoints().filter(Boolean),box=selector&&$(selector);
      if(box&&!box.hidden&&getComputedStyle(box).visibility!=='hidden'){
        const r=box.getBoundingClientRect();if(r.width)pts.push([r.left,r.top],[r.right,r.bottom]);
      }
      if(!pts.length)return {left:0,top:44,width:innerWidth,height:innerHeight-44};
      const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),m=40;
      const left=Math.min(...xs)-m,top=Math.min(...ys)-m-30;
      return {left,top,width:Math.max(...xs)+m-left,height:Math.max(...ys)+m-top};
    };
  }
  // 여러 요소를 한꺼번에 감싸는 구멍 (예: 가족 제목·↻·3칸)
  const areaOf=(...selectors)=>()=>{
    const rs=selectors.map($).filter(e=>e&&!e.hidden).map(e=>e.getBoundingClientRect()).filter(r=>r.width);
    if(!rs.length)return null;
    const left=Math.min(...rs.map(r=>r.left)),top=Math.min(...rs.map(r=>r.top));
    return {left,top,width:Math.max(...rs.map(r=>r.right))-left,height:Math.max(...rs.map(r=>r.bottom))-top};
  };
  const walkerPoint=()=>state.walker&&project(state.walker)?[project(state.walker).x*PX,project(state.walker).y*PX]:null;
  function showBoth(node) {
    const a=vec(node.lat,node.lon),b=state.walker??a,mid=a.map((x,i)=>x+b[i]),m=Math.hypot(...mid)||1;
    focusCamera({lat:Math.asin(mid[1]/m)*180/Math.PI,lon:Math.atan2(mid[0],mid[2])*180/Math.PI},'walk');
  }

  // waits for a 출발 that lands next to a first alien
  async function firstAlien() {
    radio.setStep('1/4');radio.spot(HOOKS.input);
    radio.line('관심사를 입력하면 그 단어의 이름을 가진 새 행성이 만들어진다.',{click:false});
    $('#q')?.focus();
    for(;;) {
      let message='';
      const off=on('journeyMessage',text=>{message=text;});
      await guard(once('journeyStart'));
      radio.spot('clear');radio.line('신호 추적 중… 대기하라.',{click:false});
      await guard(once('journeyEnd'));off();
      if(!message&&nodeHere())return nodeHere();
      radio.spot(HOOKS.input);
      radio.line(inputRetryLine(message),{click:false});
    }
  }
  // 걸어서 그 외계인 칸에 도착할 때까지 (arrive 이벤트 + 걷기 끝 + 그 칸). 이미 서 있으면 바로 끝낸다
  async function approach(node,line) {
    radio.spot(around(()=>[screen(node),walkerPoint()]));
    const there=()=>state.here===nodeCell(node)&&state.walkPath.length===0;
    if(there())return;
    if(line)radio.line(line,{click:false});
    await guard(once('arrive',there));
  }

  async function flow() {
    radio.open({step:'',skip});radio.spot(null);
    await guard(radio.line('착륙 확인. 이 행성에는 <단어 외계인>들이 살고 있다.'));
    await guard(radio.line('외계인들은 가족으로 이어져 있다. 가족을 따라가며 다양한 외계인을 만나는 것이 너의 임무다.'));
    await guard(radio.line('지금부터 훈련을 시작한다.'));

    for(;;) {
      // 1/4 입력
      const first=await firstAlien();

      // 2/4 접근 (첫 외계인 바로 앞에 착륙하면 곧바로 완료)
      radio.setStep('2/4');showBoth(first);
      radio.spot(around(()=>[screen(first),walkerPoint()]));
      await guard(radio.line('목표 외계인 발견.',{click:false}));
      await sleep(pause);   // 짧은 상황 알림도 읽을 틈을 준다 (피드백 11/30-6: 다음 멘트로 너무 빨리 넘어감)
      await approach(first,'외계인을 클릭해 다가가라.');
      await sleep(pause);

      // 3/4 접촉: 도착하면 정보창이 저절로 열린다 (이미 열려 있으면 바로 진행). 닫은 뒤에는 외계인을 클릭하면 다시 열린다
      radio.setStep('3/4');
      radio.spot(around(()=>[screen(first)],HOOKS.window));
      const infoLine='도착하면 정보창이 뜬다. 닫은 뒤에는 외계인을 클릭하면 다시 뜬다.';
      await guard(radio.line(infoLine));
      if(!visible(HOOKS.story)){radio.line(infoLine,{click:false});await until(()=>visible(HOOKS.story));}

      // 4/4 가족 추적
      radio.setStep('4/4');radio.spot(null);
      await guard(radio.line('정보창 속 위키백과 문서에는 다른 단어들이 링크로 걸려 있다. 그 단어들이 이 외계인의 가족이다.'));
      radio.line('가족의 위치를 찾는 중…',{click:false});
      await sleep(pause);
      await until(()=>$(HOOKS.family)?.children.length||!/찾는 중/.test($(HOOKS.familyGuide)?.textContent??'찾는 중'));
      if(!$(HOOKS.family)?.children.length) {
        await guard(radio.line('새로 만날 가족을 찾지 못했다. 다른 관심사로 출발하라.'));
        continue;   // back to 1/4
      }
      const before=state.trip.length;
      // 선택지를 열기 전에 두 신호를 모두 구독한다. 안내 타이핑 중 선택해도 놓치지 않는다.
      const started=once('journeyStart'),ended=once('journeyEnd');
      // 좁은 화면에서도 선택할 단어가 보이게 한 뒤 조작을 허용한다.
      $(HOOKS.family)?.scrollIntoView({block:'nearest'});
      radio.spot(areaOf(HOOKS.familyHead,HOOKS.familyRule,HOOKS.family));
      radio.line('아래 단어 중 하나를 눌러 가족을 만나러 가라. ↻를 누르면 다른 가족을 찾는다.',{click:false});
      await guard(started);radio.spot('clear');
      await guard(ended);
      if(state.trip.length<=before){radio.spot(HOOKS.window);await guard(radio.line('추적 실패. 다시 시도하라.'));continue;}
      const second=state.nodes[state.trip.at(-1)];
      // 새 외계인이 놓였다. 자동 이동이 켜져 있으면 캐릭터가 걸어가고(카메라는 따라간다), 꺼져 있으면 클릭해서 찾아간다
      await guard(radio.line('추적 경로 확보.',{click:false}));
      await sleep(pause);
      const auto=Boolean($(HOOKS.autoMove)?.checked);
      // 걷는 동안 카메라가 캐릭터를 따라가 새 외계인이 화면 밖으로 나가기 쉽다. 그래서
      //  자동 이동: 누를 것이 없으니 밝힌 상자 없이 화면 전체를 그대로 보여 준다
      //  수동 이동: 새 외계인을 화면 가운데로 옮기고 그 외계인만 밝혀 클릭할 곳을 알려 준다
      if(auto)radio.spot('clear');
      else {
        focusCamera({lat:second.lat,lon:second.lon},'lock');
        radio.spot(around(()=>[screen(second)]));
      }
      const said=radio.line(`이렇게 가족을 따라가면 행성 곳곳의 외계인을 만날 수 있다. ${auto?'자동 이동이 켜져 있어 캐릭터가 알아서 걸어간다.':'새 외계인을 클릭해 찾아가라.'}`,{click:false});
      // 도착할 때까지 문장을 그대로 두고, 도착한 뒤 ▼를 눌러야 다음으로 넘어간다 (예전엔 0.8초 만에 넘어갔다)
      const there=()=>state.here===nodeCell(second)&&state.walkPath.length===0;
      if(!there())await guard(once('arrive',there));
      await guard(said);
      radio.spot('clear');
      await guard(radio.hold());
      break;
    }

    // 종료
    radio.setStep('');radio.spot(false);
    // 조작 안내는 가족을 따라 한 번 걸어 본 뒤, 훈련 종료 직전에 (사용자 요청 11/30)
    await guard(radio.line('클릭하면 이동한다. 드래그하면 행성이 돌아가고, 휠을 굴리면 확대하거나 축소할 수 있다.'));
    await guard(radio.line('훈련 종료. 계급: 견습 우주인.'));
    await guard(radio.line('외계인을 많이 만날수록 계급이 오른다. 다양한 외계인과 접촉하도록.'));
    await guard(radio.line('계급은 만난 외계인 수로 정해진다. 같은 외계인은 한 번만 센다. 현재 계급은 화면 위쪽 게이지에서 확인하라.'));
    await guard(radio.line('새 단어를 직접 입력하면 새 행성이 만들어진다. 추천 단어를 고르면 지금 행성의 루트가 이어진다.'));
    await guard(radio.line('탐험을 마치면 ‘행성계로 돌아가기’를 눌러 내 행성계와 전체 기록을 확인하라.'));
  }

  function skip() { skipped?.resolve(SKIP); }
  async function start() {
    if(running||state.busy)return false;
    running=true;const first=!progress().tutorial;let resolve;
    skipped={promise:new Promise(r=>{resolve=r;}).then(()=>{throw SKIP;})};skipped.resolve=resolve;
    skipped.promise.catch(()=>{});
    try{await flow();}catch(error){if(error!==SKIP)console.error(error);}
    finally{
      radio.close();running=false;skipped=null;
      setTutorialDone(true);onFinish?.(first);   // 건너뛰어도 완료로 저장. 새로고침하면 처음부터.
    }
    return true;
  }
  return {start,isRunning:()=>running};
}
