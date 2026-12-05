// A planet is created when a visitor starts a new word journey. Its journey and
// discovery data remain isolated under that planet's storage keys.
import {expeditionPoints} from './ranks.js';
const KEY='umm.planets';
let current=0;

const PARTS=['crest','halo','antenna','horns'];
const hex=v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0');
function hsl(h,s,l) {
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return '#'+hex((r+m)*255)+hex((g+m)*255)+hex((b+m)*255);
}
function makePlanet(id,name='') {
  const groundHue=(id*137.508)%360,alienHue=((id*97+40)%300)-150;
  return Object.freeze({id,name,
    ground:Object.freeze([.11,.14,.17,.205].map(l=>hsl(groundHue,.22,l))),
    alien:Object.freeze({hue:Math.abs(alienHue)<25?alienHue+60:alienHue,part:PARTS[id%PARTS.length]}),
  });
}
function records(storage=globalThis.localStorage) {
  try {
    const saved=JSON.parse(storage?.getItem(KEY));
    if(Array.isArray(saved))return saved.filter(p=>Number.isInteger(p?.id)&&p.id>0&&typeof p.name==='string').map(p=>makePlanet(p.id,p.name));
    // Upgrade the previous counter-only registry without showing preset planets.
    if(Number.isInteger(saved?.extra)&&saved.extra>0)return Array.from({length:saved.extra},(_,i)=>makePlanet(i+1,''));
  } catch {}
  return [];
}
function write(list,storage=globalThis.localStorage) {
  try { storage?.setItem(KEY,JSON.stringify(list.map(({id,name})=>({id,name}))));return true; } catch { return false; }
}
export const PLANETS=Object.freeze([]);
export const previewPlanet=makePlanet(0,'');
export const planetList=(storage=globalThis.localStorage)=>records(storage).filter(p=>p.name.trim());
export const planetCount=(storage=globalThis.localStorage)=>planetList(storage).length;
export const planetExists=(storage,id)=>Number.isInteger(id)&&records(storage).some(p=>p.id===id);
export const planetById=(id,storage=globalThis.localStorage)=>records(storage).find(p=>p.id===id)??null;
export function createPlanet(name='',storage=globalThis.localStorage) {
  const list=records(storage),id=Math.max(0,...list.map(p=>p.id))+1;
  const made=makePlanet(id,name.trim());
  if(!write([...list,made],storage))return null;
  return made;
}
// 같은 단어의 행성: 앞뒤 공백·여러 칸 띄어쓰기·대소문자 차이는 같은 단어로 본다
const sameWord=name=>String(name??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function planetByName(name,storage=globalThis.localStorage) {
  const key=sameWord(name);if(!key)return null;
  return planetList(storage).find(p=>sameWord(p.name)===key)??null;
}
// 이름 없는 초안 행성을 지운다 (이미 있는 단어를 골라 그 행성으로 옮겨 갈 때)
export function removePlanet(id,storage=globalThis.localStorage) {
  const list=records(storage);if(!list.some(p=>p.id===id))return false;
  return write(list.filter(p=>p.id!==id),storage);
}
export function renamePlanet(id,name,storage=globalThis.localStorage) {
  const list=records(storage),index=list.findIndex(p=>p.id===id);
  if(index<0||!name.trim())return false;
  list[index]=makePlanet(id,name.trim());return write(list,storage);
}
export function setPlanet(id,storage=globalThis.localStorage) { if(!planetExists(storage,id))return false;current=id;return true; }
export function currentPlanet() { return current?planetById(current):null; }
// The new user-created galaxy must not accidentally adopt data from the old
// preset planet 1, so even its first planet receives a namespaced key.
// 행성을 고르지 않은 상태(0번: 앱은 저장·불러오기 전에 늘 행성을 고른다, 검사 코드에서만 쓰인다)는 접미사 없는 키
export const storageKey=(base,id=current)=>id?`${base}@${id}`:base;

// Compatibility helpers for mission/rank UI. There is no unlock chain now.
export const UNLOCK_NEED=0;
export function metOn(storage,id) {
  try {const s=JSON.parse(storage?.getItem(storageKey('umm.mission',id)));return Array.isArray(s?.met)?new Set(s.met).size:0;} catch {return 0;}
}
// 계급 점수 = 만난 외계인 수 + 가족 탐사 점수 (PR #29: 새 탐사 타일 8칸마다 1점)
export function rankScoreOn(storage,id) {
  let points=0;
  try {
    const saved=JSON.parse(storage?.getItem(storageKey('webglobe3',id)));
    if(Array.isArray(saved?.n))points=expeditionPoints(saved.n);
  } catch {}
  return metOn(storage,id)+points;
}
export const isUnlocked=(storage,id)=>planetExists(storage,id);
export const nextPlanet=()=>null;
export const canAddPlanet=()=>true;
export const addPlanet=(storage=globalThis.localStorage)=>createPlanet('',storage);
