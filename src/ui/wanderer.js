// 떠돌이 외계인: 탐험 중 가끔 우주인 근처에 나타나는 랜덤 이벤트.
// 클릭하면 자기 가문(위키 임의 문서)을 알려 주고, 따라가면 그 단어로 새 탐험을 시작한다.
import {state} from '../core/state.js';
import {vec,ll} from '../core/grid.js';
import {randomWord} from '../content/random-word.js';
import {project,PX,cellPx} from '../world/renderer.js';
import {camera} from '../world/camera.js';
import {currentPlanet} from '../core/planets.js';

// 12×12, two walking frames. g=body, h=highlight, n=shade, d=outline, w=eye, k=pupil, b=bundle, B=bundle shade, s=stick
// 다른 외계인 그림처럼 왼쪽 위는 밝게, 오른쪽 아래는 그림자. 테두리는 검정 대신 몸 색에 맞춘 짙은 보라 (2026-12-05)
const BODY=['....d.......','....d.......','...ddd......','..dhggd.....','.dhwwkgd..s.','.dgwwwnd.s..',
  '.dggggndsbb.','..dggggndbbB','..dngggnd.bB','...dnnnd....'];
const LEGS=[['...d...d....','..dd...dd...'],['....d.d.....','...dd.dd....']];
const COLOR={d:'#2e2452',g:'#b9a3ff',h:'#e2d8ff',n:'#8b74dc',w:'#f3e2b8',k:'#16161c',b:'#c98a4b',B:'#94623a',s:'#8a6a4a'};
function paint(canvas,frame) {
  const g=canvas.getContext('2d'),s=canvas.width/12;g.clearRect(0,0,canvas.width,canvas.height);
  [...BODY,...LEGS[frame]].forEach((row,y)=>[...row].forEach((ch,x)=>{
    if(ch!=='.'){g.fillStyle=COLOR[ch];g.fillRect(x*s,y*s,s,s);}
  }));
}
// 떠돌이 머리 위 말풍선: 나타날 때마다 이 중 하나 (예전 대사로 되돌리고 '가족·집안·가문·마을'은 '행성'으로, 2026-12-05). 누르면 그 단어로 새 행성을 만든다
export const LINES=[
  w=>`나는 '${w}' 행성의 떠돌이야. 우리 행성에 같이 갈래?`,
  w=>`쉿… 사실 난 '${w}' 행성에서 가출했어. 우리 행성이 궁금하면 같이 갈래?`,
  w=>`'${w}' 행성에 가는 길이야. 같이 갈래?`,
];
export const pickLine=(word,random=Math.random)=>LINES[Math.floor(random()*LINES.length)](word);
export function createWanderer({canAppear,onMeet,onFollow,demo=false}) {
  const root=document.createElement('div');root.className='d-wanderer';root.hidden=true;
  // Clicking the wanderer immediately starts a new planet from its word.
  root.innerHTML=`<span class="d-wcall" aria-hidden="true"></span><span class="d-wring" aria-hidden="true"></span>
    <button type="button" class="d-wbody" aria-label="떠돌이 외계인으로 새 행성 만들기"><canvas width="48" height="48"></canvas></button>`;
  // 창(정보창·보기 창·오른쪽 패널·상단 바)보다 아래에 깐다: 같은 z-index 1인 #side보다 앞에 넣어 패널이 덮고,
  // z-index 2 이상인 정보창·보기 창·상단 바도 덮는다 (피드백 27: 정보창 위로 겹쳐 나오지 않게)
  const side=document.getElementById('side');
  if(side)document.body.insertBefore(root,side);else document.body.append(root);
  const canvas=root.querySelector('canvas'),call=root.querySelector('.d-wcall');
  // 떠돌이도 그 행성 외계인 색을 따른다
  const hue=currentPlanet()?.alien?.hue||0;if(hue)canvas.style.setProperty('--w-hue',hue+'deg');
  const range=demo?[8e3,15e3]:[45e3,100e3],stay=demo?20e3:16e3;

  let at=null,drift=null,word=null,lang='ko',timer=0,leaveTimer=0,frame=0;
  const later=()=>range[0]+Math.random()*(range[1]-range[0]);
  function schedule(){clearTimeout(timer);timer=setTimeout(appear,later());}

  async function appear() {
    if(!canAppear()){schedule();return;}
    lang=state.nodes.at(-1)?.lang??'ko';
    word=await randomWord(lang);
    if(!word||!canAppear()){schedule();return;}
    // 우주인 근처, 아직 착륙 전이면 화면 가운데 근처
    const [lat,lon]=state.walker?ll(state.walker):[camera.lat,camera.lon];
    const a=Math.random()*Math.PI*2,d=state.walker?5:8;
    at={lat:lat+Math.sin(a)*d,lon:lon+Math.cos(a)*d};
    drift={lat:(Math.random()-.5)*.02,lon:(Math.random()-.5)*.03};
    call.textContent=pickLine(word);
    root.hidden=false;
    clearTimeout(leaveTimer);leaveTimer=setTimeout(leave,stay);
  }
  function leave(){root.hidden=true;root.classList.remove('met');at=null;schedule();}

  root.querySelector('.d-wbody').addEventListener('click',()=>{
    const found=word,language=lang;
    clearTimeout(leaveTimer);onMeet(found,language);leave();onFollow(found,language);
  });
  function tick(time) {
    if(!at)return;
    at={lat:Math.max(-80,Math.min(80,at.lat+drift.lat)),lon:at.lon+drift.lon};
    const p=project(vec(at.lat,at.lon));
    root.style.visibility=p?'visible':'hidden';
    if(p){root.style.left=p.x*PX+'px';root.style.top=p.y*PX+'px';}
    // 행성을 확대·축소하면 다른 외계인처럼 크기가 따라 바뀐다 (피드백 11/30-5: 항상 같은 크기라 이질적)
    // 그림 한 칸 = 다른 외계인 그림 한 칸과 같은 크기 (renderer.js pose: 칸이 28px 이상이면 2배)
    const size=12*(cellPx()>=28?2:1)*PX;
    if(canvas.dataset.size!==String(size)){canvas.dataset.size=String(size);canvas.style.width=canvas.style.height=size+'px';root.style.setProperty('--w-size',size+'px');}
    const f=Math.floor(time/260)%2;
    if(f!==frame||!canvas.dataset.drawn){frame=f;paint(canvas,f);canvas.dataset.drawn='1';}
  }
  schedule();
  return {tick,appear,leave};
}
