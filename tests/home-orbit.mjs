// 행성계 공전 궤도와 이미지 격자 채우기 (사용자 요청 2026-12-01)
import assert from 'node:assert/strict';
import {orbitLayout,orbitPoint} from '../src/ui/home.js';
import {fillRows} from '../src/content/images.js';
import {readFileSync} from 'node:fs';

const four=orbitLayout(4);
assert.equal(four.orbits.length,4);
for(let i=1;i<4;i++){
  assert.ok(four.orbits[i].rx>four.orbits[i-1].rx,'바깥 궤도일수록 크다');
  assert.ok(four.orbits[i].speed<four.orbits[i-1].speed,'바깥 궤도일수록 느리다');
}
assert.ok(four.width<=1200&&four.height<=600,'행성 3개 + [+] 는 노트북 화면에 원래 크기로 들어간다');
const many=orbitLayout(20);
assert.ok(many.width<=2*(150+19*60)+132+1,'행성이 많아지면 궤도 간격이 줄어든다');
// 앞(아래쪽)에 있으면 크고 해보다 앞(z>50), 뒤(위쪽)에 있으면 작고 해 뒤
const o={rx:200,ry:80,speed:1,phase:0};
const front=orbitPoint(o,Math.PI/2),back=orbitPoint(o,-Math.PI/2);
assert.ok(front.z>50&&back.z<50&&front.scale>back.scale);
assert.ok(Math.abs(front.y-80)<1e-9&&Math.abs(front.x)<1e-9);
// 첫 행성은 맨 앞에서 시작한다
assert.ok(orbitPoint(four.orbits[0],0).z===100);

assert.equal(fillRows(Array(30).fill(0)).length,28,'4칸 격자의 마지막 줄을 꽉 채운다');
assert.equal(fillRows(Array(3).fill(0)).length,3,'한 줄도 안 되면 그대로');
assert.equal(fillRows(Array(32).fill(0)).length,32);
// 행성이 있으면 가장 바깥 궤도에 [+ 새 행성] 칸이 돌고, 누르면 새 행성 만들기(onCreate)로 간다
const home=readFileSync(new URL('../src/ui/home.js',import.meta.url),'utf8');
assert.match(home,/home-planet home-add[\s\S]*?add\.addEventListener\('click',\(\)=>onCreate\?\.\(\)\)[\s\S]*?slots\.push\(item\)/);
assert.doesNotMatch(home,/home-placeholder|<b>행성을 만들어보세요/,'행성이 없을 때도 [+ 새 행성] 칸을 쓴다');
console.log('PASS home-orbit');
