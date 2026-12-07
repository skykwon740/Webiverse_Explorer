// 행성계 우주선·워프: 워프는 정해진 시간이 지나면 꼭 한 번 행성으로 들여보낸다 (들어가기가 막히면 안 된다)
import assert from 'node:assert/strict';

const frames=[];let clock=0,entered=0,painted=0;
const ctx=new Proxy({},{get:(_,k)=>k==='fillRect'?()=>{painted++;}:()=>{},set:()=>true});
const el=()=>({getContext:()=>ctx,setAttribute(){},style:{}});
Object.assign(globalThis,{document:{createElement:el},innerWidth:800,innerHeight:600,addEventListener(){},requestAnimationFrame:f=>frames.push(f),getComputedStyle:()=>({backgroundColor:'#000'})});
Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});

const {flyShip,shipSprite,WARP_MS}=await import('../src/ui/home-ship.js');
painted=0;shipSprite();assert.ok(painted>100,'우주선 그림이 찍힌다');

const ship=flyShip({isConnected:true,classList:{contains:()=>false},append(){},addEventListener(){}});
const run=t=>{clock=t;frames.splice(0).forEach(f=>f(t));};
ship.warp({getBoundingClientRect:()=>({left:0,top:0,width:10,height:10})},()=>entered++);
run(100);run(WARP_MS-1);assert.equal(entered,0,'워프가 도는 동안에는 아직 들어가지 않는다');
run(WARP_MS+1);run(WARP_MS+60);assert.equal(entered,1,'워프가 끝나면 한 번만 들어간다');

// 좁은 화면(세로 목록)에서는 워프 없이 바로 들어간다
let flat=0;
flyShip({isConnected:true,classList:{contains:c=>c==='home-flat'},append(){},addEventListener(){}}).warp({},()=>flat++);
assert.equal(flat,1,'좁은 화면에서는 바로 들어간다');
console.log('home-ship: ok');
