// 행성계에서 마우스를 따라 나는 우주선과, 행성에 들어갈 때의 워프 (design/pixel-hq-mockup 시안 B안, 2026-12-07).
// 화면 전체를 덮는 그림 층 하나에 그린다 (그림 한 칸 = 화면 2px). 누르는 것은 막지 않는다
import {hash} from '../world/art.js';

// 우주선 그림 (오른쪽을 본다). 글자 한 칸 = 픽셀 한 칸, '.' = 빈 칸. 바깥선(o)은 자동으로 두른다
const SHIP_COLORS={W:'#f4f6fb',w:'#cfd6e6',g:'#8f9bbd',G:'#5d6990',o:'#171a2c',v:'#2a2a2a',k:'#202020',x:'#ffffff',
  r:'#f08a4b',R:'#a8552c',b:'#6fdcff',B:'#2f6f8a'};
const SHIP=[
  '........bbbbb.......',
  '......bbxWWWWbb.....',
  '.....bxWWWWkkkBb....',
  '.....bWWWWkvxvkB....',
  '.....bWWWWkvvvkB....',
  '..GgwwwwwwwwwwwwwW..',
  '.GrrWWWWWWWWWWWWWWWw',
  'GGrRwWWbWWWbWWWbWWw.',
  '.GGggwwwwwwwwwwwww..',
  '...GGggggggggggg....',
];
export function shipSprite() {
  const w=22,h=12,g=Array.from({length:h},()=>Array(w).fill('.'));
  SHIP.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch!=='.')g[j+1][i+1]=ch;}));
  const out=g.map(row=>row.slice());
  g.forEach((row,y)=>row.forEach((c,x)=>{
    if(c==='.'&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{const n=g[y+dy]?.[x+dx];return n&&n!=='.';}))out[y][x]='o';
  }));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  out.forEach((row,y)=>row.forEach((ch,x)=>{if(ch!=='.'){ctx.fillStyle=SHIP_COLORS[ch];ctx.fillRect(x,y,1,1);}}));
  return canvas;
}


export const WARP_MS=620;   // 워프가 도는 시간: 이만큼 지난 뒤에 행성으로 들어간다
const STREAK=['#ffffff','#6fdcff','#bfeaff','#ff8fd8','#ffe066'];

export function flyShip(root) {
  const canvas=document.createElement('canvas');canvas.className='home-top';canvas.setAttribute('aria-hidden','true');root.append(canvas);
  const g=canvas.getContext('2d'),sprite=shipSprite(),trail=[];
  let pos=null,aim=null,face=1,prev=performance.now(),warp=null;
  const size=()=>{canvas.width=Math.ceil(innerWidth/2);canvas.height=Math.ceil(innerHeight/2);};
  size();addEventListener('resize',()=>{if(root.isConnected)size();});
  // 뒤로 가기로 이 화면에 돌아오면 워프가 덮은 채로 남지 않게 한다
  addEventListener('pageshow',()=>{warp=null;canvas.style.zIndex='';});
  root.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||warp)return;
    aim=[e.clientX/2-16,e.clientY/2+12];   // 가리키는 곳을 가리지 않게 왼쪽 아래에 머문다
    pos??=[aim[0]-70,aim[1]+24];           // 처음에는 옆에서 날아온다
  });

  function drawWarp(now) {
    const p=Math.min(1,(now-warp.start)/WARP_MS),[cx,cy]=warp.at,reach=Math.hypot(canvas.width,canvas.height);
    g.globalAlpha=p*p*p;g.fillStyle=warp.bg;g.fillRect(0,0,canvas.width,canvas.height);   // 끝에는 다음 화면의 바탕색으로 덮인다
    g.globalAlpha=Math.min(1,.35+p*1.2)*(1-p**6);
    // 빛줄기: 행성에서 바깥으로 쏟아진다. 화면 밖으로 나간 줄기는 안쪽에서 다시 나와 끝까지 촘촘하다
    for(let i=0;i<210;i++) {
      const a=hash(i*3+1)*6.2832,far=hash(i*3+2),head=(.05+(far+p*p*1.9*(.6+far))%1)*reach,len=(3+p*90)*(.35+far);
      g.fillStyle=STREAK[i%5];
      for(let s=0;s<len;s++){const r=head-s;if(r<5)break;const w=s<len*.4?2:1;g.fillRect(Math.round(cx+Math.cos(a)*r),Math.round(cy+Math.sin(a)*r*.82),w,w);}
    }
    g.globalAlpha=1;
    if(p>=1&&warp.done){const done=warp.done;warp.done=null;done();}
  }
  function frame(now) {
    if(!root.isConnected)return;
    requestAnimationFrame(frame);
    const dt=Math.max(.001,Math.min(.05,(now-prev)/1000));prev=now;
    g.clearRect(0,0,canvas.width,canvas.height);
    if(!pos||root.classList.contains('home-flat'))return;
    const ease=Math.min(1,dt*(warp?9:5)),dx=(aim[0]-pos[0])*ease,dy=(aim[1]-pos[1])*ease,speed=Math.hypot(dx,dy)/dt;
    const tail0=[pos[0]-face*11,pos[1]+1];
    pos[0]+=dx;pos[1]+=dy;if(Math.abs(dx)>.15)face=Math.sign(dx);
    const x=Math.round(pos[0]),y=Math.round(pos[1]+Math.sin(now/380)*1.2),tail1=[x-face*11,y+1];
    // 꼬리 불빛: 지나온 자리를 따라 남고, 빠를수록 오래 간다
    const n=Math.max(1,Math.ceil(Math.hypot(tail1[0]-tail0[0],tail1[1]-tail0[1])/1.5));
    for(let k=1;k<=n;k++)trail.push({x:tail0[0]+(tail1[0]-tail0[0])*k/n,y:tail0[1]+(tail1[1]-tail0[1])*k/n+(hash(now+k)-.5)*1.6,life:1,fade:speed>40?1.5:4});
    for(let k=trail.length-1;k>=0;k--) {
      const s=trail[k];s.life-=dt*s.fade;if(s.life<=0){trail.splice(k,1);continue;}
      g.globalAlpha=Math.min(1,s.life*1.3);g.fillStyle=s.life>.75?'#ffffff':s.life>.4?'#6fdcff':'#3b8fd0';
      const w=s.life>.55?2:1;g.fillRect(Math.round(s.x),Math.round(s.y),w,w);
    }
    g.globalAlpha=1;
    if(!warp||now-warp.start<WARP_MS*.45) {
      g.save();g.translate(x,y);g.scale(face,1);g.drawImage(sprite,-11,-6);g.restore();
    }
    if(warp)drawWarp(now);
  }
  requestAnimationFrame(frame);

  // 행성 그림 쪽으로 날아들며 워프한 뒤 done 을 부른다. 좁은 화면(세로 목록)에서는 바로 부른다
  return {warp(target,done) {
    if(warp)return;
    if(root.classList.contains('home-flat')){done();return;}
    const r=target.getBoundingClientRect();
    aim=[(r.left+r.width/2)/2,(r.top+r.height/2)/2];pos??=[aim[0]-40,aim[1]+20];
    warp={start:performance.now(),at:aim,done,bg:getComputedStyle(root).backgroundColor};
    canvas.style.zIndex='60';
  }};
}
