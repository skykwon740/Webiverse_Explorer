// 행성계(홈) 튜토리얼: 한 번 방문에 한 단계만, 본 단계는 다시 보여 주지 않는다 (피드백 12/05-22-1)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tourStage,bubbleSpot} from '../src/ui/home-tour.js';

assert.equal(tourStage({planets:0,met:0,seen:{}}),'intro','처음: 빈 행성을 눌러 첫 행성 탐험');
assert.equal(tourStage({planets:0,met:0,seen:{intro:true}}),null);
assert.equal(tourStage({planets:1,met:0,seen:{intro:true}}),null,'아직 아무도 못 만났으면 기다린다');
assert.equal(tourStage({planets:1,met:3,seen:{intro:true}}),'back','첫 탐험 뒤 처음 돌아옴');
assert.equal(tourStage({planets:2,met:3,seen:{intro:true}}),'back','한 번에 한 단계: 공유는 다음 방문');
assert.equal(tourStage({planets:2,met:3,seen:{intro:true,back:true}}),'share');
assert.equal(tourStage({planets:5,met:9,seen:{intro:true,back:true,share:true}}),null);
const src=fs.readFileSync(new URL('../src/ui/home-tour.js',import.meta.url),'utf8');
for(const line of ['본부 연결. 여기는 새롭게 탐험할 미지의 행성계다.','관심 있는 단어 하나를 입력하여 행성 명칭을 지정하라. 여러 단어를 탐험할수록 행성계가 넓어진다.',
  '‘+ 새 행성’을 눌러 첫 행성을 탐험하라.','‘+ 새 행성’을 누르면 언제든 새 단어로 행성을 하나 더 만들 수 있다.','탐험 기록이 행성계에 반영되었다. 행성에는 걸어온 길이 무늬로 남는다.',
  '아래 숫자는 행성계 전체 기록이다. 만난 외계인, 만든 행성, 정복한 행성을 확인하라.','행성을 누르면 그 행성으로 돌아가 탐험을 이어 간다.',
  '‘내 행성계 공유하기’를 누르면 링크와 QR 코드로 행성계를 보여 줄 수 있다.'])
  assert.ok(src.includes(line),'확정 문구: '+line);
const home=fs.readFileSync(new URL('../src/ui/home.js',import.meta.url),'utf8');
assert.ok(home.includes('<h1 id="homeTitle">행성계</h1>')&&home.includes('새 단어를 탐험하여 행성계를 넓혀보아요.'));
// 말풍선: 대상 아래, 자리가 없으면 위, 화면 밖으로 나가지 않는다
const view={width:360,height:110,viewW:1280,viewH:800};
let b=bubbleSpot({left:600,top:300,width:80,height:80},view);
assert.equal(b.side,'below');assert.equal(b.top,396);assert.equal(b.left+b.tail,640,'꼬리가 대상 가운데를 가리킨다');
b=bubbleSpot({left:600,top:650,width:80,height:80},view);assert.equal(b.side,'above');assert.ok(b.top+110<=650);
b=bubbleSpot({left:5,top:300,width:40,height:40},view);assert.equal(b.left,12,'왼쪽 끝에서도 화면 안');
b=bubbleSpot(null,view);assert.equal(b.side,'none');assert.equal(b.left,460);
console.log('PASS home-tour');
