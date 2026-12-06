import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createJourney} from '../src/journey.js';
import {state,load,stepTo} from '../src/core/state.js';
import {CELL_COUNT,nodeCell} from '../src/core/grid.js';
import {emit} from '../src/core/events.js';
import {loadProgress,progress} from '../src/core/progress.js';

// Run the actual tutorial with a radio/DOM adapter; keep journey, state and events real.
let source=fs.readFileSync(new URL('../src/ui/tutorial.js',import.meta.url),'utf8');
source=source.replace(/import \{project,PX\} from '[^']+';/,"const project=()=>({x:100,y:100}),PX=1;");
source=source.replace(/import \{focusCamera\} from '[^']+';/,'const focusCamera=()=>{};');
source=source.replace(/from '(\.[^']+)'/g,(_,path)=>`from '${new URL(path,new URL('../src/ui/tutorial.js',import.meta.url)).href}'`);
const {createTutorial}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

for(const [count,auto] of [[3,true],[1,false]]) {
  const data=new Map([['webglobe3',JSON.stringify({c:'0'.repeat(CELL_COUNT),n:[],r:[],t:[],h:-1,g:[]})]]);
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  load();loadProgress();
  const rect={left:20,right:200,top:100,bottom:200,width:180,height:100};
  const element={hidden:false,getBoundingClientRect:()=>rect};
  const family={...element,children:Array(count).fill({}),scrollIntoView(){}};
  // 정보창: 도착하면 열려 있다 (닫았다 다시 열기 연습은 없다, 2026-12-05)
  const win={...element};
  globalThis.document={querySelector:s=>s==='#familyBoxes'?family:s==='#autoMove'?{checked:auto}:s==='#q'?{focus(){}}:s==='#resultActions'?win:element};
  globalThis.getComputedStyle=()=>({visibility:'visible'});
  const journey=createJourney({wiki:{search:async q=>q,describe:async()=>''},
    onStart:()=>emit('journeyStart'),onFinish:()=>emit('journeyEnd'),
    onChange(){},onFocus(){},onArrive:()=>emit('arrive'),onMessage(){}});
  let selected=false,finished=false,closed=false;
  const lines=[],spots=[];
  const radio={open(){},close(){closed=true;},spot(target){spots.push([lines.length,target]);},setStep(){},
    // [다음 ▶] 클릭은 없다: hold()를 부르면 안 된다 (피드백 12/05-22)
    hold(){throw new Error('the tutorial must not wait for a click');},
    line(text,options={}) {
      lines.push(text);
      if(text.startsWith('행성 이름이 될 단어를 입력'))setImmediate(()=>journey.run('고양이','ko'));
      if(text.startsWith('가족 카드에 마우스를 올려')) {
        assert.equal(options.click,false,'selecting a word must not require an extra radio click');
        // Select immediately, while this instruction would still be typing in the UI.
        selected=true;
        journey.extend('고양잇과','ko').then(node=>{
          const arrive=()=>{stepTo(nodeCell(node));emit('arrive');};
          if(auto)arrive();else setTimeout(arrive,30);
        });
      }
      return Promise.resolve();
    }};
  // 드래그·확대·게이지 확인은 바로 해 본 것으로 친다
  const actions={turned:()=>()=>true,zoomed:()=>()=>true,touched:()=>Promise.resolve()};
  const tutorial=createTutorial({radio,pause:0,actions,onFinish(){finished=true;}});
  let timeout;
  try {
    await Promise.race([tutorial.start(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('family choice stalled the tutorial')),4000);})]);
  } finally {clearTimeout(timeout);}
  assert.equal(selected,true);
  assert.ok(lines.findIndex(l=>l.startsWith('이렇게 행성 곳곳의'))<lines.findIndex(l=>l.startsWith('드래그해서')),'after arriving it moves on by itself');
  assert.equal(state.trip.length,2,'the selected family extends the journey');
  assert.equal(finished,true);assert.equal(closed,true);
  assert.equal(tutorial.isRunning(),false);assert.equal(progress().tutorial,true);
  assert.equal(lines.at(-1),'훈련 종료.','training ends with the very last line (2026-12-05)');
  const rank=lines.indexOf('외계인을 많이 만날수록 계급이 오른다.');
  assert.ok(lines[rank-2].startsWith('드래그해서')&&lines[rank-1].startsWith('휠을 굴려'),'controls are practised right before the rank part');
  assert.ok(lines.includes('먼 외계인을 찾아갈수록 승급 점수를 추가로 얻는다. (10km마다 +1점)'));
  assert.equal(lines.filter(l=>l.startsWith('드래그해서')).length,1,'controls are practised once');
  assert.equal(lines.some(l=>/게이지에 마우스|점 남았다|닫았다가|메모를 남기면|찾는 중|추적 경로 확보|현재 계급|가족을 골라라/.test(l)),false,'removed lines stay out');
  // 검색창 안내 때는 검색창을, 행성계로 돌아가기 안내 때는 그 버튼을 밝힌다
  const lit=index=>spots.filter(([at])=>at<=index).at(-1)?.[1];
  assert.equal(lit(lines.findIndex(l=>l.startsWith('새 단어를 입력하면'))),'#bar');
  assert.equal(lit(lines.findIndex(l=>l.startsWith('탐험을 마치면'))),'.d-end');
}
console.log('PASS: immediate family selection during instructions completes tutorial, with three/one choices and automatic/manual arrival.');
