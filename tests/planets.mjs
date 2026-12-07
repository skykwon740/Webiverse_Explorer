// 행성계(새 흐름): 미리 정해진 행성 없이, 새 단어로 탐험을 시작할 때마다 행성이 하나씩 생긴다.
// 행성마다 저장(지구본·진행도·관심)이 따로, 튜토리얼 완료는 하나, 계급 점수 = 만난 외계인 + 탐사 점수, 홈화면 행성 무늬 읽기
import assert from 'node:assert/strict';
import {PLANETS,setPlanet,currentPlanet,storageKey,isUnlocked,metOn,rankScoreOn,planetById,planetList,planetCount,createPlanet,renamePlanet,canAddPlanet,planetByName,removePlanet} from '../src/core/planets.js';
import {state,load,save,beginJourney,addJourneyNode,completeJourney,stepTo,ROAD,stopSaving,flushMovementSave} from '../src/core/state.js';
import {loadProgress,progress,markMet,setTutorialDone} from '../src/core/progress.js';
import {loadInterests,saveInterest,getInterest} from '../src/core/interests.js';
import {readPlanetMap} from '../src/core/planet-map.js';
import {RANKS,expeditionPoints,legPoints} from '../src/core/ranks.js';
import {CELL_COUNT,cellNeighbours} from '../src/core/grid.js';

const data=new Map();
const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v))};
globalThis.localStorage=storage;

// 처음에는 행성이 없다 (미리 정해진 1·2·3번 행성 없음)
assert.deepEqual(PLANETS,[]);assert.equal(planetCount(storage),0);assert.deepEqual(planetList(storage),[]);
assert.equal(currentPlanet(),null);
assert.equal(storageKey('webglobe3'),'webglobe3','No planet chosen: plain key (tests only, the app always picks a planet)');
assert.equal(storageKey('umm.mission',2),'umm.mission@2');
assert.equal(setPlanet(1),false,'A planet that was never made cannot be chosen');

// 새 단어로 출발하면 그 이름으로 행성이 생긴다. 번호는 1부터 차례로
const space=createPlanet('우주',storage),music=createPlanet('음악',storage);
assert.equal(space.id,1);assert.equal(space.name,'우주');assert.equal(music.id,2);
assert.deepEqual(planetList(storage).map(p=>p.name),['우주','음악']);assert.equal(planetCount(storage),2);
assert.equal(isUnlocked(storage,2),true,'Every made planet is open (no unlock chain)');
assert.equal(canAddPlanet(storage),true,'A new planet can always be started');
assert.equal(renamePlanet(1,'우주 탐사',storage),true);assert.equal(planetById(1,storage).name,'우주 탐사');
assert.equal(renamePlanet(1,'  ',storage),false,'An empty name is refused');
// 이름 없는 초안 행성은 목록에 보이지 않는다 (예: 단어를 아직 고르지 않은 새 행성)
const draft=createPlanet('',storage);assert.equal(draft.id,3);assert.equal(planetCount(storage),2);

// 이미 있는 단어는 그 행성을 찾는다 (같은 단어 행성이 또 생기지 않게). 공백·대소문자 차이는 같은 단어
assert.equal(planetByName('음악',storage).id,2);assert.equal(planetByName('  음악 ',storage).id,2);
assert.equal(planetByName('우주  탐사',storage).id,1);assert.equal(planetByName('없는 단어',storage),null);assert.equal(planetByName('',storage),null);
const tmp=createPlanet('',storage);assert.equal(removePlanet(tmp.id,storage),true);assert.equal(planetById(tmp.id,storage),null);
assert.equal(removePlanet(999,storage),false);
const app=(await import('node:fs')).readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
assert.match(app,/const existing=planetByName\(word,store\);\s*if\(existing\) \{[\s\S]*?location\.assign\(planetUrl\(existing\.id\)\)[\s\S]*?const made=createPlanet\(word,store\)/,'An existing word goes to its planet before a new one is made');
// 행성마다 생김새(땅 색·외계인)가 다르고, 같은 번호는 늘 같다
for(let i=4;i<=12;i++)createPlanet('단어'+i,storage);
const many=planetList(storage);
assert.equal(new Set(many.map(p=>p.ground.join())).size,many.length,'Each planet has its own ground colour');
assert.equal(new Set(many.map(p=>p.alien.hue+p.alien.part)).size,many.length,'Each planet has its own alien look');
assert.deepEqual(planetById(7,storage),planetById(7,storage));
data.set('umm.planets','{broken');assert.equal(planetCount(storage),0,'A broken registry shows no planets');
data.set('umm.planets',JSON.stringify([{id:1,name:'우주'},{id:2,name:'음악'}]));

// 예전 1번 행성 저장(접미사 없는 키)은 새 행성계의 1번 행성으로 끌려오지 않는다
data.set('webglobe3',JSON.stringify({c:'0'.repeat(CELL_COUNT),n:[],r:[],t:[],h:-1,g:[]}));
assert.equal(setPlanet(1,storage),true);assert.equal(currentPlanet().name,'우주');
assert.equal(storageKey('webglobe3'),'webglobe3@1');
assert.equal(load(),false,'Planet 1 of the new galaxy does not adopt the old save');
data.delete('webglobe3');

// 진행도는 행성마다 따로, 튜토리얼 완료는 하나 (접미사 없는 umm.mission에 둔다)
loadProgress(storage);markMet('농구','ko');setTutorialDone();
assert.deepEqual(JSON.parse(data.get('umm.mission@1')).met,['ko:농구']);
assert.equal(JSON.parse(data.get('umm.mission')).tutorial,true);
setPlanet(2,storage);loadProgress(storage);
assert.equal(progress().met,0,'A new planet starts at 0 aliens (rank per planet)');
assert.equal(progress().tutorial,true,'The tutorial is not repeated on a new planet');
markMet('우주','ko');markMet('농구','ko');
assert.deepEqual(JSON.parse(data.get('umm.mission@2')).met,['ko:우주','ko:농구']);
assert.deepEqual(JSON.parse(data.get('umm.mission@1')).met,['ko:농구'],'Planet 1 progress untouched');
assert.equal(metOn(storage,1),1);assert.equal(metOn(storage,2),2);
data.set('umm.mission@1','{broken');assert.equal(metOn(storage,1),0,'A broken save counts nothing');
setPlanet(1,storage);loadProgress(storage);markMet('농구','ko');

// 계급 점수 = 만난 외계인 수 + 탐사 점수(고른 가족 단어까지 거리 10칸마다 1점(길마다 따로)). 홈화면·결과의 계급이 이것을 쓴다
assert.equal(rankScoreOn(storage,1),1);
data.set('webglobe3@1',JSON.stringify({n:[{familyLeg:{done:true,path:Array(20).fill(0),revealed:20}}]}));
assert.equal(rankScoreOn(storage,1),3,'1 alien + a 20 km route (2 points)');
data.set('webglobe3@1',JSON.stringify({n:[{familyLeg:{done:true,path:Array(19).fill(0),revealed:19}}]}));
assert.equal(rankScoreOn(storage,1),2,'A 19 km route is still 1 point');
data.delete('webglobe3@1');
assert.equal(RANKS.at(-1).need,25);
// 승급 가산점: 고른 단어까지 거리(칸 수) 10칸마다 1점, 길마다 따로 (앞 길의 남은 칸을 잇지 않는다). 새로 밝힌 칸 수와는 상관없다
const legOf=(n,revealed=0,done=true)=>({familyLeg:{done,path:Array(n).fill(0),revealed}});
assert.equal(legPoints(legOf(9).familyLeg),0);assert.equal(legPoints(legOf(10).familyLeg),1);assert.equal(legPoints(legOf(23).familyLeg),2);
assert.equal(legPoints(legOf(12,0).familyLeg),1,'Distance counts even over tiles already lit');
assert.equal(legPoints(legOf(30,30,false).familyLeg),0,'An unfinished route gives nothing yet');
assert.equal(expeditionPoints([legOf(7),legOf(5)]),0,'7 + 5 km routes are not added together');
assert.equal(expeditionPoints([legOf(12),legOf(25)]),3);

// 관심·메모도 행성마다 따로
loadInterests(storage);saveInterest({t:'농구',lang:'ko'},{heart:true,memo:'1번 메모'});
setPlanet(2,storage);loadInterests(storage);
assert.deepEqual(getInterest({t:'농구',lang:'ko'}),{heart:false,memo:''});
saveInterest({t:'농구',lang:'ko'},{memo:'2번 메모'});
assert.equal(JSON.parse(data.get('webglobe-interests-v1@1'))[JSON.stringify(['ko','농구'])].memo,'1번 메모');
assert.equal(JSON.parse(data.get('webglobe-interests-v1@2'))[JSON.stringify(['ko','농구'])].memo,'2번 메모');

// 지구본 저장도 행성마다 따로. 2번 행성 저장이 1번을 덮지 않는다
setPlanet(1,storage);
data.set('webglobe3@1',JSON.stringify({c:'0'.repeat(CELL_COUNT),n:[],r:[],t:[],h:-1,g:[]}));
assert.equal(load(),true);
const one=data.get('webglobe3@1');
setPlanet(2,storage);assert.equal(load(),false,'Planet 2 has no save yet');
beginJourney('음악');addJourneyNode('음악','ko','');completeJourney();
const start=state.here,next=cellNeighbours(start)[0];stepTo(next);
assert.equal(save(),true);
assert.equal(data.get('webglobe3@1'),one,'Planet 1 globe untouched');
assert.ok(data.get('webglobe3@2'));

// 홈화면 무늬: 2번 행성의 칠해진 칸과 루트 색, 캐릭터 위치. 1번(빈 행성)은 무늬 없음
const map=readPlanetMap(storage,2);
assert.ok(map.paint.size>=2);assert.equal(map.here,next);
assert.equal(map.paint.get(start),state.journeys[0].color);
assert.ok([...map.paint.keys()].every(c=>state.cells[c]>=1&&state.cells[c]!==5&&state.cells[c]!==6));
assert.equal(state.cells[next]>=ROAD,true);
assert.equal(readPlanetMap(storage,1).paint.size,0);
assert.equal(readPlanetMap(storage,3).paint.size,0,'No save → empty map');
data.set('webglobe3@3','{broken');assert.equal(readPlanetMap(storage,3).here,-1);
// 초기화(다시 시작하기) 뒤에는 페이지를 떠날 때의 이동 저장이 지운 지구본을 되살리지 않는다
data.clear();stopSaving();flushMovementSave();
assert.equal(save(),false);assert.equal(data.size,0,'Nothing is written back after a reset');
// 다른 창에서 초기화하면 열어 둔 행성이 저장에서 사라진다. 그 창도 저장을 멈추고 행성계로 돌아가야 한다
// (그대로 두면 다음 그리기에서 멈춰 걷기가 안 되고 지운 지구본을 다시 저장한다: 사용자 신고 2026-12-07)
assert.equal(currentPlanet(),null,'The open planet is gone after a reset in another window');
assert.match(app,/addEventListener\('storage',\(\)=>\{if\(!currentPlanet\(\)\)\{stopSaving\(\);location\.assign\(planetUrl\(null\)\);\}\}\)/,'A planet page follows a reset made in another window');
console.log('PASS: no preset planets, a planet per new word (named, numbered, own look), old planet-1 save not adopted, per-planet progress/interests/globe saves, one tutorial flag, rank score = aliens + expedition points, home planet pattern read-only, no save after reset.');
