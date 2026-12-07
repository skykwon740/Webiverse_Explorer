// 고화질 픽셀 시안의 그림 도구 검사 (world/art.js) + 외계인 그림을 매 장면 다시 만들지 않는지
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ramp,bayer,planetGround,rgbHsl} from '../src/world/art.js';

// 색 계단: 8단, 어두운 쪽에서 밝은 쪽으로만 간다
const tones=ramp([280,.3,.17],8),light=tones.map(c=>rgbHsl(c)[2]);
assert.equal(tones.length,8);
for(let i=1;i<8;i++)assert.ok(light[i]>light[i-1],`색 계단 ${i}단이 앞 단보다 밝아야 한다`);

// 디더 무늬: 4×4 안에서 서로 다른 16가지 값, 모두 0과 1 사이
const seen=new Set();
for(let y=0;y<4;y++)for(let x=0;x<4;x++){const v=bayer(x,y);assert.ok(v>0&&v<1);seen.add(v);}
assert.equal(seen.size,16);

// 행성 땅: 얼룩 2벌 × 대기 4단계 × 명암 8단, 칸마다 높낮이 -2~2. 같은 행성은 다시 만들어도 같은 땅
const planet={id:2,ground:['#1d1820','#241e28','#2b2430','#342b3a']},vec=c=>[Math.sin(c),Math.cos(c),Math.sin(c*1.7)];
const ground=planetGround(planet,vec,64);
assert.deepEqual([ground.tones.length,ground.tones[0].length,ground.tones[0][0].length],[2,4,8]);
for(const t of ground.terrain)assert.ok(t>=-2&&t<=2);
assert.deepEqual([...planetGround(planet,vec,64).terrain],[...ground.terrain]);

// currentPlanet()은 부를 때마다 새 객체를 준다. 객체끼리 비교하면 외계인 그림 10장을 매 장면 다시 만들어 화면이 끊긴다
const renderer=readFileSync(new URL('../src/world/renderer.js',import.meta.url),'utf8');
assert.match(renderer,/alienSetKey===key/);
assert.doesNotMatch(renderer,/===planet\)return alienSet/);

// 행성계 행성의 윤기 점: 빛 쪽에 거의 흰 점이 생기고, 잠긴 행성에는 없다
const {drawPlanet}=await import('../src/ui/home.js');
const paintOf=locked=>{let out;drawPlanet({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:i=>{out=i.data;},fillRect(){}})},planet,undefined,locked);return out;};
const brightest=px=>{let best=0,at=0;for(let k=0;k<px.length;k+=4){const v=px[k]+px[k+1]+px[k+2];if(v>best){best=v;at=k/4;}}return {best,x:at%48,y:Math.floor(at/48)};};
const shine=brightest(paintOf(false));
assert.ok(shine.best>600,'윤기 점은 거의 흰색');
assert.ok(shine.x<24&&shine.y<24,'빛이 왼쪽 위에서 오므로 윤기 점도 왼쪽 위');
assert.ok(brightest(paintOf(true)).best<400,'잠긴 행성에는 윤기 점이 없다');

// 시안 B안: 워프는 정해진 시간이 지나면 꼭 한 번 행성으로 들여보낸다 (들어가기가 막히면 안 된다)
{
  const frames=[];let clock=0,entered=0;
  const ctx=new Proxy({},{get:()=>()=>{},set:()=>true}),el=()=>({getContext:()=>ctx,setAttribute(){},style:{}});
  Object.assign(globalThis,{document:{createElement:el},innerWidth:800,innerHeight:600,addEventListener(){},requestAnimationFrame:f=>frames.push(f),getComputedStyle:()=>({backgroundColor:'#000'})});
  Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});
  const {flyShip,WARP_MS}=await import('../src/ui/home-ship.js');
  const ship=flyShip({isConnected:true,classList:{contains:()=>false},append(){},addEventListener(){}});
  const run=t=>{clock=t;frames.splice(0).forEach(f=>f(t));};
  ship.warp({getBoundingClientRect:()=>({left:0,top:0,width:10,height:10})},()=>entered++);
  run(100);run(WARP_MS-1);assert.equal(entered,0,'워프가 도는 동안에는 아직 들어가지 않는다');
  run(WARP_MS+1);run(WARP_MS+60);assert.equal(entered,1,'워프가 끝나면 한 번만 들어간다');
}
console.log('pixel-art: ok');
