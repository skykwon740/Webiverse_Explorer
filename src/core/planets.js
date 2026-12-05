// 행성계: 행성 목록, 지금 탐험 중인 행성, 행성별 저장 키, 잠금 해제 (팀 결정: 홈화면·잠금된 새로운 행성·행성마다 진행도).
// 1번 행성은 예전 저장 키를 그대로 쓴다 → 이미 하던 탐험이 그대로 1번 행성이 된다.
import {RANKS,expeditionPoints} from './ranks.js';

// ground = 아직 밝혀지지 않은 땅의 명암 4단계 (어두움 → 밝음). 1번은 원래 지구본 색
// alien = 그 행성 외계인의 생김새 (피드백 11/30-12: 행성이 달라지면 외계인 생김새도 달라지면 좋겠다)
//   hue: 몸 색을 돌리는 각도(°, 0이면 원래 초록), part: 머리에 붙는 것 ('' 없음 · 'antenna' 더듬이 · 'horns' 뿔 · 'crest' 볏 · 'halo' 고리)
// 기본 행성은 3개. 4번부터는 행성계의 [+ 새 행성]으로 끝없이 더한다 (피드백 11/30-11, 사용자 결정 2026-12-01)
export const PLANETS=Object.freeze([
  {id:1,name:'1번 행성',ground:['#1c262e','#243039','#2c3a45','#354552'],alien:{hue:0,part:''}},
  {id:2,name:'2번 행성',ground:['#251c2b','#2f2338','#3a2b45','#463453'],alien:{hue:200,part:'antenna'}},
  {id:3,name:'3번 행성',ground:['#1f2a22','#27352b','#304034','#3a4c3e'],alien:{hue:110,part:'horns'}},
].map(p=>Object.freeze({...p,ground:Object.freeze(p.ground),alien:Object.freeze(p.alien)})));

// 4번부터의 행성은 번호만으로 정해진다: 같은 번호면 언제나 같은 땅 색·외계인 생김새
const PARTS=['crest','halo','antenna','horns'];
const hex=v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0');
function hsl(h,s,l) {
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return '#'+hex((r+m)*255)+hex((g+m)*255)+hex((b+m)*255);
}
export function makePlanet(id) {
  const groundHue=(id*137.508)%360;                         // 황금각: 이웃 번호끼리 색이 겹치지 않는다
  const alienHue=((id*97+40)%300)-150;                      // -150~150° (0 근처 = 1번 행성과 같은 초록은 피한다)
  return Object.freeze({
    id,name:`${id}번 행성`,
    ground:Object.freeze([.11,.14,.17,.205].map(l=>hsl(groundHue,.22,l))),
    alien:Object.freeze({hue:Math.abs(alienHue)<25?alienHue+60:alienHue,part:PARTS[id%PARTS.length]}),
  });
}

// 새로 만든 행성 수 (localStorage 'umm.planets' = {"extra":n})
const EXTRA_KEY='umm.planets';
const extraCount=storage=>{
  try{const n=JSON.parse(storage?.getItem(EXTRA_KEY))?.extra;return Number.isInteger(n)&&n>0?n:0;}catch{return 0;}
};
export const planetCount=(storage=globalThis.localStorage)=>PLANETS.length+extraCount(storage);
export const planetExists=(storage,id)=>Number.isInteger(id)&&id>=1&&id<=planetCount(storage);
export const planetList=(storage=globalThis.localStorage)=>
  Array.from({length:planetCount(storage)},(_,i)=>planetById(i+1));

let current=1;
export const planetById=id=>!Number.isInteger(id)||id<1?null:PLANETS.find(p=>p.id===id)??makePlanet(id);
export function setPlanet(id,storage=globalThis.localStorage) { if(!planetExists(storage,id))return false; current=id; return true; }
export function currentPlanet() { return planetById(current); }
// 이미 있는 다음 행성 (없으면 null — 마지막 행성)
export const nextPlanet=(id=current,storage=globalThis.localStorage)=>planetExists(storage,id+1)?planetById(id+1):null;
// 행성마다 따로 저장한다. 1번 행성은 원래 키, 나머지는 '키@번호'
export function storageKey(base,id=current) { return id===1?base:`${base}@${id}`; }

// 앞 행성에서 최고 계급(행성의 지배자)이 되면 다음 행성이 열린다 (사용자 결정 2026-11-25)
export const UNLOCK_NEED=RANKS.at(-1).need;
// 그 행성에서 만난 외계인 수 (진행도 저장 'umm.mission'을 읽기만 한다)
export function metOn(storage,id) {
  try {
    const s=JSON.parse(storage?.getItem(storageKey('umm.mission',id)));
    return Array.isArray(s?.met)?new Set(s.met.filter(x=>typeof x==='string')).size:0;
  } catch { return 0; }
}
export function rankScoreOn(storage,id) {
  let points=0;
  try {
    const saved=JSON.parse(storage?.getItem(storageKey('webglobe3',id)));
    if(Array.isArray(saved?.n))points=expeditionPoints(saved.n);
  } catch {}
  return metOn(storage,id)+points;
}
export function isUnlocked(storage,id) {
  if(!planetExists(storage,id))return false;
  return id===1||rankScoreOn(storage,id-1)>=UNLOCK_NEED;
}
// [+ 새 행성]: 마지막 행성에서 '행성의 지배자'가 되면 새 행성을 하나 더 만들 수 있다 (사용자 결정 2026-12-01)
export const canAddPlanet=(storage=globalThis.localStorage)=>rankScoreOn(storage,planetCount(storage))>=UNLOCK_NEED;
export function addPlanet(storage=globalThis.localStorage) {
  if(!canAddPlanet(storage))return null;
  const extra=extraCount(storage)+1;
  try{storage.setItem(EXTRA_KEY,JSON.stringify({extra}));}catch{return null;}
  return planetById(PLANETS.length+extra);
}
