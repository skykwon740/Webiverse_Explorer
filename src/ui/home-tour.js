// 행성계(홈) 튜토리얼: 화면마다 처음 들어왔을 때 그 화면만 짧게 설명한다 (피드백 12/05-22-1: 한 번에 다 설명 X).
//   ① 처음 (행성 0개)          → ‘+ 새 행성’을 눌러 첫 행성을 탐험하게 한다 (누르면 행성 튜토리얼로 이어진다)
//   ② 첫 탐험 뒤 처음 돌아옴    → 행성 무늬 · 아래 통계 · 행성을 누르면 이어서 탐험 · ‘+ 새 행성’으로 더 만들기
//   ③ 행성이 2개 이상 생김      → 공유 버튼
// 한 번 방문에 한 단계만. 본 단계는 umm.homeTour에 적어 두고 다시 보여 주지 않는다 (건너뛰면 남은 단계도 모두 본 것으로).
// 디자인 (사용자 결정 12/05): 넓은 화면은 밝힌 대상 옆에 꼬리 달린 말풍선, 좁은 화면은 행성 화면과 같은 아래 무전 창.
// 문구: 사용자 확정 12/05.
import {createRadio,fontsReady} from './radio.js';

const KEY='umm.homeTour';
const STAGES=['intro','back','share'];
const NARROW='(max-width:700px)';   // home.css의 세로 목록(home-flat)과 같은 기준
function read(storage) { try{const s=JSON.parse(storage?.getItem(KEY));return s&&typeof s==='object'?s:{};}catch{return {};} }
function write(storage,seen) { try{storage?.setItem(KEY,JSON.stringify(seen));}catch{} }

// 이번 방문에 보여 줄 단계 (없으면 null). DOM 없이 판단만 한다
export function tourStage({planets=0,met=0,seen={}}) {
  if(!planets)return seen.intro?null:'intro';
  if(met>0&&!seen.back)return 'back';
  if(planets>=2&&!seen.share)return 'share';
  return null;
}

// 말풍선 자리: 대상 아래에 두고, 아래가 모자라면 위로. 대상이 없으면 화면 가운데.
// 돌려주는 tail은 말풍선 안에서 꼬리가 가리킬 x (px)
export function bubbleSpot(target,{width,height,viewW,viewH,gap=16,margin=12}) {
  if(!target) return {left:Math.round((viewW-width)/2),top:Math.round((viewH-height)/2),side:'none',tail:0};
  const cx=target.left+target.width/2;
  const left=Math.round(Math.max(margin,Math.min(viewW-width-margin,cx-width/2)));
  const below=target.top+target.height+gap,above=target.top-gap-height;
  const side=below+height<=viewH-margin||above<margin?'below':'above';
  const top=Math.round(side==='below'?Math.min(below,viewH-height-margin):above);
  return {left,top,side,tail:Math.round(Math.max(18,Math.min(width-18,cx-left)))};
}

export function startHomeTour({root,storage,planets,met}) {
  const seen=read(storage),stage=tourStage({planets,met,seen});
  if(!stage)return null;
  write(storage,{...seen,[stage]:true});   // 시작하면 본 것으로: 새로고침해도 같은 설명을 다시 띄우지 않는다
  const radio=createRadio({parent:root});
  const box=root.querySelector('.d-radio'),hole=root.querySelector('.d-hole');
  const $=s=>root.querySelector(s);
  const narrow=globalThis.matchMedia?.(NARROW);
  let stopped=false,target=null;
  const skip=()=>{stopped=true;write(storage,Object.fromEntries(STAGES.map(k=>[k,true])));end();};
  const spot=selector=>{target=selector?$(selector):null;radio.spot(target);};
  // 넓은 화면: 말풍선을 밝힌 대상 옆에 붙인다. 행성이 공전하므로 매 프레임 자리를 다시 잡는다
  function placeBubble() {
    const bubble=!narrow?.matches;box.classList.toggle('d-bubble',bubble);
    if(!bubble){box.style.left=box.style.top='';box.classList.remove('below','above');return;}
    const r=target&&hole.classList.contains('on')?hole.getBoundingClientRect():null;
    const s=bubbleSpot(r,{width:box.offsetWidth,height:box.offsetHeight,viewW:innerWidth,viewH:innerHeight});
    box.style.left=s.left+'px';box.style.top=s.top+'px';box.style.bottom='auto';
    box.classList.toggle('below',s.side==='below');box.classList.toggle('above',s.side==='above');
    box.style.setProperty('--tail',s.tail+'px');
  }
  const follow=()=>{if(stopped||!root.isConnected)return;radio.tick();placeBubble();requestAnimationFrame(follow);};
  function end(){stopped=true;radio.close();box.classList.remove('d-bubble');}
  const say=async text=>{if(!stopped)await radio.line(text);};

  async function run() {
    await fontsReady();await new Promise(r=>setTimeout(r,400));
    if(stopped||!root.isConnected)return;
    radio.open({skip});placeBubble();requestAnimationFrame(follow);
    if(stage==='intro') {
      spot(null);
      await say('본부 연결. 여기는 새롭게 탐험할 미지의 행성계다.');
      await say('관심 있는 단어 하나를 입력하여 행성 명칭을 지정하라. 여러 단어를 탐험할수록 행성계가 넓어진다.');
      if(stopped)return;
      spot('.home-add');
      radio.line('‘+ 새 행성’을 눌러 첫 행성을 탐험하라.',{click:false});
      return;   // ‘+ 새 행성’을 누르면 행성 화면으로 넘어가고, 거기서 행성 튜토리얼이 이어진다
    }
    if(stage==='back') {
      spot('.home-system');
      await say('탐험 기록이 행성계에 반영되었다. 행성에는 걸어온 길이 무늬로 남는다.');
      spot('.home-summary');
      await say('아래 숫자는 행성계 전체 기록이다. 만난 외계인, 만든 행성, 정복한 행성을 확인하라.');
      // 누르지 않아도 된다: 읽고 나면 다음으로 (사용자 결정 12/05)
      spot('.home-system');
      await say('행성을 누르면 그 행성으로 돌아가 탐험을 이어 간다.');
      spot('.home-add');
      await say('‘+ 새 행성’을 누르면 언제든 새 단어로 행성을 하나 더 만들 수 있다.');
    }
    if(stage==='share') {
      spot('.home-share');
      await say('‘내 행성계 공유하기’를 누르면 링크와 QR 코드로 행성계를 보여 줄 수 있다.');
    }
    end();
  }
  run();
  return {stage,skip};
}
