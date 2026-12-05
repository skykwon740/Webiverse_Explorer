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
  // 정보창: 튜토리얼이 "닫았다가 다시 열어라"라고 하면 닫고 → 다시 연다 (3/4는 직접 해 봐야 넘어간다)
  const win={...element};
  globalThis.document={querySelector:s=>s==='#familyBoxes'?family:s==='#autoMove'?{checked:auto}:s==='#q'?{focus(){}}:s==='#resultActions'?win:element};
  globalThis.getComputedStyle=()=>({visibility:'visible'});
  const journey=createJourney({wiki:{search:async q=>q,describe:async()=>''},
    onStart:()=>emit('journeyStart'),onFinish:()=>emit('journeyEnd'),
    onChange(){},onFocus(){},onArrive:()=>emit('arrive'),onMessage(){}});
  let selected=false,finished=false,closed=false,reopened=false;
  const lines=[];
  const radio={open(){},close(){closed=true;},spot(){},setStep(){},
    // [다음 ▶] 클릭은 없다: hold()를 부르면 안 된다 (피드백 12/05-22)
    hold(){throw new Error('the tutorial must not wait for a click');},
    line(text,options={}) {
      lines.push(text);
      if(text.startsWith('행성 이름이 될 단어를 입력'))setImmediate(()=>journey.run('고양이','ko'));
      if(text.startsWith('정보창을 닫았다가')) {
        assert.equal(options.click,false,'closing and reopening the window is the action');
        setTimeout(()=>{win.hidden=true;setTimeout(()=>{win.hidden=false;reopened=true;},200);},50);
      }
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
  assert.equal(reopened,true,'3/4 waits until the window is closed and opened again');
  assert.ok(lines.findIndex(l=>l.startsWith('이렇게 가족을 따라가면'))<lines.findIndex(l=>l.startsWith('드래그해')),'after arriving it moves on by itself');
  assert.equal(state.trip.length,2,'the selected family extends the journey');
  assert.equal(finished,true);assert.equal(closed,true);
  assert.equal(tutorial.isRunning(),false);assert.equal(progress().tutorial,true);
  assert.ok(lines.includes('훈련 종료. 계급: 견습 우주인.'));
  const end=lines.indexOf('훈련 종료. 계급: 견습 우주인.');
  assert.ok(lines[end-2].startsWith('드래그해')&&lines[end-1].startsWith('휠을 굴려'),'controls are practised right before the training ends');
  assert.equal(lines.filter(l=>l.startsWith('드래그해')).length,1,'controls are practised once');
  assert.ok(lines.includes('위쪽 계급 게이지에 마우스를 올려 확인하라.'),'the rank gauge is pointed out');
  assert.ok(lines.some(l=>/^현재 견습 우주인\. 다음 계급 .+까지 \d+점 남았다\.$/.test(l)),'after looking at the gauge it says how far the next rank is');
}
console.log('PASS: immediate family selection during instructions completes tutorial, with three/one choices and automatic/manual arrival.');
