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
  globalThis.document={querySelector:s=>s==='#familyBoxes'?family:s==='#autoMove'?{checked:auto}:s==='#q'?{focus(){}}:element};
  globalThis.getComputedStyle=()=>({visibility:'visible'});
  const journey=createJourney({wiki:{search:async q=>q,describe:async()=>''},
    onStart:()=>emit('journeyStart'),onFinish:()=>emit('journeyEnd'),
    onChange(){},onFocus(){},onArrive:()=>emit('arrive'),onMessage(){}});
  let selected=false,finished=false,closed=false,heldAfterArrival=false;
  const lines=[];
  const radio={open(){},close(){closed=true;},spot(){},setStep(){},
    // 「이렇게 가족을 따라가면…」은 도착한 뒤 ▼ 클릭을 기다린다 (바로 넘어가지 않는다)
    hold(){if(lines.at(-1)?.startsWith('이렇게 가족을 따라가면')&&state.here===nodeCell(state.nodes[state.trip.at(-1)]))heldAfterArrival=true;return Promise.resolve();},
    line(text,options={}) {
      lines.push(text);
      if(text.startsWith('관심사를 입력하라.'))setImmediate(()=>journey.run('고양이','ko'));
      if(text.startsWith('아래 단어 중 하나를 눌러')) {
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
  const tutorial=createTutorial({radio,pause:0,onFinish(){finished=true;}});
  let timeout;
  try {
    await Promise.race([tutorial.start(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('family choice stalled the tutorial')),4000);})]);
  } finally {clearTimeout(timeout);}
  assert.equal(selected,true);
  assert.equal(heldAfterArrival,true,'the follow-the-family line waits for a click after arrival');
  assert.equal(state.trip.length,2,'the selected family extends the journey');
  assert.equal(finished,true);assert.equal(closed,true);
  assert.equal(tutorial.isRunning(),false);assert.equal(progress().tutorial,true);
  assert.ok(lines.includes('훈련 종료. 계급: 견습 우주인.'));
  const end=lines.indexOf('훈련 종료. 계급: 견습 우주인.');
  assert.ok(lines[end-1].startsWith('클릭하면 이동한다.'),'controls are explained right before the training ends');
  assert.equal(lines.filter(l=>l.startsWith('클릭하면 이동한다.')).length,1,'controls are explained once');
}
console.log('PASS: immediate family selection during instructions completes tutorial, with three/one choices and automatic/manual arrival.');
