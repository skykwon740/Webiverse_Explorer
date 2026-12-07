// 홈화면 = 행성계 (팀 결정: 홈화면 · 잠금된 새로운 행성 · 행성마다 진행도 · 행성계 마지막 페이지).
// 처음 들어올 때와 탐험을 마친 뒤에 같은 화면을 본다. 행성에는 지금까지 걸어온 길이 무늬로 남는다.
import {createSpace,planetGround,bayer,hexRgb,mixRgb} from '../world/art.js';   // 고화질 픽셀 시안(2026-12-07): 탐험 화면과 같은 우주·땅
import {makeShareUrl,renderQr} from './share.js';   // 공유 링크·QR (주소창·스크립트를 다루므로 ui 층)
import {startHomeTour} from './home-tour.js';
import {flyShip} from './home-ship.js';   // 시안 B안: 마우스를 따라 나는 우주선 + 들어갈 때 워프
import {planetList,metOn,rankScoreOn} from '../core/planets.js';
import {readPlanetMap} from '../core/planet-map.js';
import {RANKS,rankOf,gaugeSegments} from '../core/ranks.js';
import {countText} from './gauge.js';
import {cellOf,cellVec,ll,CELL_COUNT} from '../core/grid.js';

const SIZE=48;                                    // 행성 그림 한 변(픽셀). 화면에서는 정확히 2배(96px)로 늘려 픽셀이 또렷하게 보인다
const RAD=Math.PI/180;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LIGHT=(()=>{const v=[-0.45,0.55,0.7],m=Math.hypot(...v);return v.map(x=>x/m);})();   // 렌더러와 같은 빛 방향
const LOCK=['..xxxx..','.x....x.','.x....x.','xxxxxxxx','xxxooxxx','xxxooxxx','xxxxxxxx'];

// 행성 하나: 아직 밝혀지지 않은 땅은 행성 색 명암(8단 + 디더 + 가장자리 대기), 걸어온 칸은 루트 색. 잠긴 행성은 어둡게 + 자물쇠
// spin: 경도를 이만큼 돌려 그린다(°). 행성계에서 행성이 천천히 돈다 (피드백 11/30-11)
// light: 빛이 오는 쪽. 행성계에서는 가운데 해 쪽이 밝다 (시안)
const grounds=new Map();
const groundFor=planet=>{if(!grounds.has(planet.id))grounds.set(planet.id,planetGround(planet,cellVec,CELL_COUNT));return grounds.get(planet.id);};
export const haloOf=planet=>{const [r,g,b]=groundFor(planet).atmo;return `rgba(${r},${g},${b},.55)`;};
export function drawPlanet(canvas,planet,{paint=new Map(),here=-1}={},locked=false,spin=0,light=LIGHT) {
  const g=canvas.getContext('2d'),image=g.createImageData(SIZE,SIZE),px=image.data;
  const [lat,lon0]=here>=0?ll(cellVec(here)):[20,-30],lon=lon0+spin;
  const cl=Math.cos(lat*RAD),sl=Math.sin(lat*RAD),co=Math.cos(lon*RAD),so=Math.sin(lon*RAD);
  const {tones,terrain,patch}=groundFor(planet);
  const r=SIZE/2-1,gm=Math.hypot(light[0],light[1],light[2]+1),gloss=[light[0]/gm,light[1]/gm,(light[2]+1)/gm];   // 빛과 눈 사이 방향: 윤기 점이 생기는 곳
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++) {
    const dx=(x+.5-SIZE/2)/r,dy=(SIZE/2-y-.5)/r,d2=dx*dx+dy*dy;
    if(d2>1)continue;
    const z=Math.sqrt(1-d2),wy=dy*cl+z*sl,z1=-dy*sl+z*cl,wx=dx*co+z1*so,wz=-dx*so+z1*co;
    const lit=dx*light[0]+dy*light[1]+z*light[2],f=lit<-.2?0:lit>.95?1:(lit+.2)/1.15,d=bayer(x,y);
    const cell=cellOf(wx,wy,wz),color=paint.get(cell);
    // 땅 무늬: 칸마다 정해진 높낮이·얼룩. 행성이 돌 때 무늬가 함께 돌아 회전이 보인다
    let rgb;
    if(color&&!locked)rgb=hexRgb(color);
    else {
      const shade=Math.max(0,Math.min(7,Math.floor(f*5.3+d*.6+.2)+1+terrain[cell])),rim=(1-z)*(1-z)*(.3+.7*f);
      rgb=tones[patch[cell]][rim>.8&&f>.45?3:rim>.5+d*.2?2:rim>.2+d*.2?1:0][shade];
    }
    if(locked)rgb=rgb.map(v=>Math.round(v*.55));
    else {
      // 장난감처럼 반들반들한 윤기 점 (아스트로봇 은하 지도의 행성 참고): 속은 거의 흰색, 둘레는 디더로 번진다
      const shine=Math.max(0,dx*gloss[0]+dy*gloss[1]+z*gloss[2])**60;
      if(shine>.5+d*.2)rgb=mixRgb(rgb,[255,255,255],.82);else if(shine>.16+d*.22)rgb=mixRgb(rgb,[255,255,255],.3);
    }
    const k=(y*SIZE+x)*4;px[k]=rgb[0];px[k+1]=rgb[1];px[k+2]=rgb[2];px[k+3]=255;
  }
  g.putImageData(image,0,0);
  if(locked) {
    g.fillStyle='#9aa7ae';
    const ox=SIZE/2-4,oy=SIZE/2-4;
    LOCK.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='x')g.fillRect(ox+i,oy+j,1,1);}));
  }
}

// 가운데 해 (사용자 요청 2026-12-05: 픽셀 태양 + 행성처럼 입체감)
// 둥근 핵은 행성과 같은 빛 방향으로 명암을 넣는다 (표면 얼룩·짧은 불티는 뺌, 2026-12-05).
// 둘레에는 굽이치는 긴 불꽃 8개. t(초)에 따라 불꽃이 일렁이며 아주 천천히 돈다
// 시안: 그림을 1.5배 촘촘하게(72칸, 화면 2배) 찍고 명암 경계에 디더를 넣었다. 모양·불꽃 수는 그대로
export const SUN_SIZE=72;
const SUN_CORE=16.5;
const SUN_SHADE=['#d9520f','#f07f19','#f9a825','#ffcd45','#ffe27a'];   // 어두운 쪽 → 밝은 쪽
const SUN_RIM='#c8380e';
const FLAME=['#e8720f','#f59a1c','#fbbf24','#ffd66b'];               // 뿌리 → 끝
const rgbOf=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function drawSun(canvas,t=0) {
  const g=canvas.getContext('2d'),N=SUN_SIZE,image=g.createImageData(N,N),px=image.data,c=N/2;
  const put=(x,y,hex)=>{x=Math.floor(x);y=Math.floor(y);if(x<0||y<0||x>=N||y>=N)return;const k=(y*N+x)*4,[r,gr,b]=rgbOf(hex);px[k]=r;px[k+1]=gr;px[k+2]=b;px[k+3]=255;};
  const turn=t*.05;
  // 긴 불꽃: 뿌리는 굵고 주황, 끝은 가늘고 연노랑. 옆으로 굽이친다
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4+turn,ux=Math.cos(a),uy=Math.sin(a),len=i%2?13.5:16.5;
    for(let s=0;s<=len;s+=.25) {
      const r=SUN_CORE+2.2+s,side=2.4*Math.sin(s*.4+t*2.2+i*1.7)*(s/len),w=s<4.5?2.4:s<len*.7?1.6:.9;
      const color=FLAME[Math.min(3,Math.floor(s/len*4))];
      for(let d=-w;d<=w;d+=.5)put(c+ux*r-uy*(side+d),c+uy*r+ux*(side+d),color);
    }
  }
  // 핵: 행성과 같은 빛으로 5단 명암 + 붉은 테두리
  for(let y=0;y<N;y++)for(let x=0;x<N;x++) {
    const dx=(x+.5-c)/SUN_CORE,dy=(c-y-.5)/SUN_CORE,d2=dx*dx+dy*dy;
    if(d2>1)continue;
    if(d2>.86){put(x,y,SUN_RIM);continue;}
    const z=Math.sqrt(1-d2),light=dx*LIGHT[0]+dy*LIGHT[1]+z*LIGHT[2]+(bayer(x,y)-.5)*.13;
    const level=light>.85?4:light>.65?3:light>.4?2:light>.1?1:0;
    put(x,y,SUN_SHADE[level]);
  }
  g.putImageData(image,0,0);
}

// 행성 칸: 계급 게이지는 늘 보이고, 멈췄을 때(마우스·키보드로 고를 때)만 아래에 '밝힌 칸 N개' → 밝힌 칸 막대 → '만난 외계인 N명'. 계급 그래프 뒤, 밝힌 칸 막대 뒤는 살짝 띄운다 (2026-12-05)
function meter(met,score,explored) {
  const text=countText(explored,CELL_COUNT);
  return `<span class="home-meter" aria-hidden="true">${gaugeSegments(score).map(s=>
    `<span style="flex-grow:${s.to-s.from};--c:${s.rank.visor}"><i style="width:${(s.fill*100).toFixed(1)}%"></i></span>`).join('')}</span>
    <small class="home-gap">밝힌 칸 ${explored.toLocaleString('en-US')}개</small>
    <span class="home-area" role="img" aria-label="밝힌 칸 수 ${text}"><i style="width:${explored?`max(2px,${(explored/CELL_COUNT*100).toFixed(2)}%)`:'0'}"></i></span>
    <small class="home-gap">만난 외계인 ${met}명</small>`;
}

// 공전 궤도 (사용자 요청 2026-12-01: "행성계에서는 원래 원 형태로 빙빙 돌잖아!")
// 해를 가운데 두고 비스듬히 본 타원 궤도. 안쪽 궤도일수록 빨리 돈다(케플러 법칙처럼 반지름^1.5).
// 행성에 마우스를 올리거나 키보드로 고르면 모두 멈춰서 누르기 쉽다. 좁은 화면·움직임 줄이기 설정에서는 돌지 않는다.
const R0=150,TILT=.4,SLOT_W=132,SLOT_H=176,BASE_SPEED=.22;
export function orbitLayout(count) {
  const gap=count>1?Math.max(60,Math.min(120,480/(count-1))):120;
  const orbits=Array.from({length:count},(_,i)=>{const rx=R0+i*gap;return{rx,ry:rx*TILT,speed:BASE_SPEED*(R0/rx)**1.5,phase:Math.PI/2+i*2.39996};});
  const last=orbits.at(-1)??{rx:R0,ry:R0*TILT};
  return {orbits,width:2*last.rx+SLOT_W,height:2*last.ry+SLOT_H};
}
// 궤도 위 자리: 아래쪽(앞)일수록 크고 밝게, 해보다 앞에 그린다
export function orbitPoint(orbit,t) {
  const a=orbit.phase+orbit.speed*t,front=Math.sin(a),depth=(front+1)/2;
  return {x:orbit.rx*Math.cos(a),y:orbit.ry*front,scale:.78+.22*depth,z:Math.round(depth*100),light:.7+.3*depth};
}

export function createHome({storage,onEnter,onCreate,onReset}) {
  document.body.classList.add('at-home');
  const root=document.createElement('main');
  root.id='home';root.setAttribute('aria-labelledby','homeTitle');
  root.innerHTML=`<canvas class="home-stars" aria-hidden="true"></canvas>
    <h1 id="homeTitle">행성계</h1>
    <p class="home-hint">새 단어를 탐험하여 행성계를 넓혀보아요.</p>
    <div class="home-system"><div class="home-space"><canvas class="home-fx" aria-hidden="true"></canvas><span class="home-sun-glow" aria-hidden="true"></span><canvas class="home-sun" width="${SUN_SIZE}" height="${SUN_SIZE}" aria-hidden="true"></canvas><ol class="home-planets"></ol><canvas class="home-sparks" aria-hidden="true"></canvas></div></div>
    <section class="home-summary" aria-label="탐험 통계"></section>
    <div class="home-actions"><button type="button" class="home-share">내 행성계 공유하기</button></div>
    <button type="button" class="home-reset">다시 시작하기</button>
    <section class="home-share-modal" hidden role="dialog" aria-modal="true" aria-label="행성계 공유"></section>`;
  document.body.append(root);
  const sun=root.querySelector('.home-sun');drawSun(sun);
  const list=root.querySelector('.home-planets'),space=root.querySelector('.home-space'),system=root.querySelector('.home-system'),spinning=[];
  const planets=planetList(storage),slots=[];
  let ship=null;   // 시안 B안: 움직임 줄이기 설정이면 없다 → 워프 없이 바로 들어간다
  for(const planet of planets) {
    const met=metOn(storage,planet.id),score=rankScoreOn(storage,planet.id),rank=rankOf(score).rank;
    const item=document.createElement('li'),button=document.createElement('button');
    button.type='button';button.className='home-planet';button.dataset.id=String(planet.id);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;canvas.setAttribute('aria-hidden','true');
    button.append(canvas);
    // 잠금 조건에는 바로 앞 행성 이름을 표시한다.
    const tier=RANKS.length-rankOf(score).index;
    const map=readPlanetMap(storage,planet.id);
    button.insertAdjacentHTML('beforeend',`<b>${esc(planet.name)}</b><span class="home-rank"><b class="home-grade">${tier}급</b><span>${esc(rank.name)}</span></span>${meter(met,score,map.paint.size)}`);
    button.addEventListener('click',()=>ship?ship.warp(canvas,()=>onEnter(planet.id)):onEnter(planet.id));
    drawPlanet(canvas,planet,map);canvas.style.setProperty('--halo',haloOf(planet));
    spinning.push({canvas,planet,map,locked:false,speed:5+planet.id%3*1.5});
    item.className='home-slot';item.append(button);list.append(item);slots.push(item);
  }
  {
    // [+ 새 행성]: 가장 바깥에 새 궤도를 하나 더 두고 함께 돈다. 누르면 새 단어로 새 행성을 만든다
    // (feat/esther-feedback-1130의 [+ 새 행성] 칸을 새 흐름에 맞게 되살림, 2026-12-05)
    // 행성이 하나도 없을 때도 같은 칸 하나만 해 옆 궤도에 둔다 (예전 빈 행성 자리표시 칸 대신)
    const item=document.createElement('li'),add=document.createElement('button');
    add.type='button';add.className='home-planet home-add';
    add.innerHTML='<span class="home-plus" aria-hidden="true">+</span><b>새 행성</b>';
    add.addEventListener('click',()=>onCreate?.());
    item.className='home-slot';item.append(add);list.append(item);slots.push(item);
  }

  // 궤도 그리기 + 화면에 맞게 줄이기
  const layout=orbitLayout(slots.length);
  const cx=layout.width/2,cy=layout.height/2;
  for(const o of layout.orbits) {
    const ring=document.createElement('span');ring.className='home-orbit';ring.setAttribute('aria-hidden','true');
    Object.assign(ring.style,{left:cx-o.rx+'px',top:cy-o.ry+'px',width:2*o.rx+'px',height:2*o.ry+'px'});
    space.prepend(ring);
  }
  const narrow=globalThis.matchMedia?.('(max-width:700px)');
  const fit=()=>{
    const flat=!!narrow?.matches;root.classList.toggle('home-flat',flat);
    if(flat){system.style.width=system.style.height=space.style.width=space.style.height=space.style.transform='';return;}
    space.style.width=layout.width+'px';space.style.height=layout.height+'px';
    // 세로: 화면 높이에서 제목·안내·통계 상자·간격·여백을 뺀 만큼만 쓴다 → 행성이 많아도 '내 행성계' 제목이 잘리지 않는다
    const cs=getComputedStyle(root),gap=parseFloat(cs.rowGap)||0,pad=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
    const others=[...root.children].filter(e=>e!==system&&!e.hidden&&getComputedStyle(e).position!=='fixed');
    const used=others.reduce((sum,e)=>sum+e.offsetHeight,0)+gap*others.length+pad;
    const avail=Math.max(320,(globalThis.innerWidth||1200)-32),availH=Math.max(200,(globalThis.innerHeight||800)-used);
    const k=Math.max(.35,Math.min(1,avail/layout.width,availH/layout.height));
    system.style.width=layout.width*k+'px';system.style.height=layout.height*k+'px';space.style.transform=`scale(${k})`;
  };
  let t=0;
  const spots=[];   // 행성마다 지금 자리(궤도 좌표)와 크기: 고른 행성 둘레의 반짝이가 따라간다
  const place=()=>{
    if(root.classList.contains('home-flat')){slots.forEach(s=>{s.style.transform=s.style.zIndex=s.style.filter='';});return;}
    layout.orbits.forEach((o,i)=>{
      const p=orbitPoint(o,t),s=slots[i];
      const bob=Math.sin(t*1.4+i*2.2)*3;   // 시안: 행성이 제각각 둥실 떠오르내린다
      s.style.transform=`translate(${cx+p.x}px,${(cy+p.y+bob).toFixed(1)}px) scale(${p.scale.toFixed(3)})`;
      s.style.zIndex=String(p.z);s.style.setProperty('--light',p.light.toFixed(2));
      spots[i]={x:cx+p.x,y:cy+p.y+bob,scale:p.scale};
    });
  };
  fit();place();
  const onResize=()=>{if(!root.isConnected){globalThis.removeEventListener?.('resize',onResize);return;}fit();place();};
  globalThis.addEventListener?.('resize',onResize);
  // 마우스를 올리거나 키보드로 고른 동안 멈춘다
  let held=0,focused=false,picked=-1;   // picked: 지금 고른 행성 칸 번호 (새 행성 칸은 빼고), 없으면 -1
  const slotOf=e=>slots.indexOf(e.target.closest?.('.home-planet:not(.home-add)')?.parentElement);
  list.addEventListener('pointerover',e=>{if(e.target.closest?.('.home-planet')){held=1;picked=slotOf(e);}});
  list.addEventListener('pointerout',e=>{if(!e.relatedTarget?.closest?.('.home-planet')){held=0;picked=-1;}});
  root.addEventListener('focusin',e=>{focused=!!e.target.closest?.('.home-planet');if(focused)picked=slotOf(e);});
  root.addEventListener('focusout',()=>{focused=false;picked=-1;});

  // 시안: 궤도를 따라 흐르는 빛점과 행성 뒤에 남는 반짝이 꼬리 (그림 한 칸 = 화면 2px)
  const fx=root.querySelector('.home-fx');
  fx.width=Math.ceil(layout.width/2);fx.height=Math.ceil(layout.height/2);
  fx.style.width=layout.width+'px';fx.style.height=layout.height+'px';
  // 궤도 선 (아스트로봇 은하 지도 참고, 2026-12-07): 점선 대신 끊기지 않는 밝은 선. 한 번 그려 두고 장면마다 붙인다.
  // 칸 단위 타원을 가로·세로로 한 번씩 훑어 한 칸 굵기로 끊김 없이 찍는다
  const rings=document.createElement('canvas');rings.width=fx.width;rings.height=fx.height;
  {
    const rg=rings.getContext('2d'),ox=cx/2,oy=cy/2;rg.fillStyle='#ffe3f5';
    for(const o of layout.orbits) {
      const rx=o.rx/2,ry=o.ry/2;
      for(let x=-Math.floor(rx);x<=rx;x++){const y=ry*Math.sqrt(1-(x/rx)**2);if(ry*ry*Math.abs(x)<=rx*rx*y)for(const s of [1,-1])rg.fillRect(Math.round(ox+x),Math.round(oy+s*y),1,1);}
      for(let y=-Math.floor(ry);y<=ry;y++){const x=rx*Math.sqrt(1-(y/ry)**2);if(ry*ry*x>rx*rx*Math.abs(y))for(const s of [1,-1])rg.fillRect(Math.round(ox+s*x),Math.round(oy+y),1,1);}
    }
  }
  function drawOrbitFx(now) {
    const g=fx.getContext('2d');g.clearRect(0,0,fx.width,fx.height);
    if(root.classList.contains('home-flat'))return;
    g.globalAlpha=.46;g.drawImage(rings,0,0);   // 이름·계급 글 뒤를 지나가므로 너무 밝지 않게
    const at=(o,a)=>[Math.round((cx+o.rx*Math.cos(a))/2),Math.round((cy+o.ry*Math.sin(a))/2)];
    layout.orbits.forEach((o,i)=>{
      for(let n=0;n<2;n++) {
        const head=now/1000*(.5+.13*(i%3))*(R0/o.rx)+n*Math.PI+i*1.7;
        for(let k=0;k<14;k++){const [x,y]=at(o,head-k*5/o.rx);g.globalAlpha=(1-k/14)*.85;g.fillStyle=k<2?'#ffffff':'#6fdcff';g.fillRect(x,y,1,1);}
      }
      if(i>=planets.length)return;
      const a0=o.phase+o.speed*t,beat=Math.floor(now/160);
      for(let k=0;k<12;k++) {
        if((k*7+beat+i*3)%4===0)continue;   // 꼬리가 깜빡이며 흩어진다
        const [x,y]=at(o,a0-(58+k*9)/o.rx);g.globalAlpha=(1-k/12)*.7;g.fillStyle=k%3?'#f3e2b8':'#ffffff';g.fillRect(x,y+(k%2),1,1);
      }
    });
    g.globalAlpha=1;
  }
  drawOrbitFx(0);   // 움직임 줄이기 설정에서도 궤도 선은 보인다
  // 고른 행성 둘레에서 노란 별이 깜빡이며 돈다 (아스트로봇 은하 지도에서 고른 행성의 반짝임 참고). 글이 있는 아래쪽은 비운다
  const sparks=root.querySelector('.home-sparks');
  sparks.width=fx.width;sparks.height=fx.height;sparks.style.width=fx.style.width;sparks.style.height=fx.style.height;
  function drawSparks(now) {
    const g=sparks.getContext('2d');g.clearRect(0,0,sparks.width,sparks.height);
    const spot=spots[picked];if(!spot||root.classList.contains('home-flat'))return;
    for(let k=0;k<10;k++) {
      const a=k*.628+now/2600,size=(Math.floor(now/110)+k*2)%5;if(!size||Math.sin(a)>.5)continue;
      const r=(56+k*37%21)*spot.scale,x=Math.round((spot.x+Math.cos(a)*r)/2),y=Math.round((spot.y+Math.sin(a)*r)/2);
      g.fillStyle='#ffe066';if(size>1){g.fillRect(x-1,y,3,1);g.fillRect(x,y-1,1,3);}if(size>3){g.fillRect(x-2,y,5,1);g.fillRect(x,y-2,1,5);}
      g.fillStyle='#ffffff';g.fillRect(x,y,1,1);
    }
  }
  // 해 쪽에서 오는 빛: 해보다 뒤(위)에 있으면 얼굴 전체가, 앞(아래)에 있으면 위쪽만 밝다
  const lightAt=i=>{
    const o=layout.orbits[i];if(!o||root.classList.contains('home-flat'))return LIGHT;
    const a=o.phase+o.speed*t,v=[-Math.cos(a)*.75,Math.sin(a)*.3+.25,.6-Math.sin(a)*.25],m=Math.hypot(...v);
    return v.map(x=>x/m);
  };
  // 우주 배경: 탐험 화면과 같은 성운·별·별똥별. 천천히 흐르고 마우스를 따라 겹마다 다르게 밀린다
  const sky=createSpace(root.querySelector('.home-stars'),{seed:3,hue:330,vivid:true});
  let aimX=0,aimY=0,lookX=0,lookY=0;
  const sizeSky=()=>{sky.resize(Math.ceil((globalThis.innerWidth||1200)/2),Math.ceil((globalThis.innerHeight||800)/2));sky.draw(performance.now(),lookX,lookY);};
  sizeSky();globalThis.addEventListener?.('resize',()=>{if(root.isConnected)sizeSky();});
  root.addEventListener('pointermove',e=>{aimX=(e.clientX/innerWidth-.5)*26;aimY=(e.clientY/innerHeight-.5)*16;});

  // 행성이 제자리에서 돌고(자전) 해 둘레를 돈다(공전). 움직임 줄이기 설정이면 둘 다 멈춘다
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(!still&&typeof requestAnimationFrame==='function') {
    ship=flyShip(root);
    let lastSpin=0,lastSky=0,prev=performance.now();const t0=prev;
    const turn=now=>{
      if(!root.isConnected)return;
      const dt=Math.min(.1,(now-prev)/1000);prev=now;
      if(!held&&!focused){t+=dt;place();}
      if(now-lastSpin>=80){lastSpin=now;const s=(now-t0)/1000;spinning.forEach((p,i)=>drawPlanet(p.canvas,p.planet,p.map,p.locked,s*p.speed,lightAt(i)));drawSun(sun,s);}
      if(now-lastSky>=40){lastSky=now;lookX+=(aimX-lookX)*.08;lookY+=(aimY-lookY)*.08;sky.draw(now,(now-t0)*.0016+lookX,lookY);drawOrbitFx(now);drawSparks(now);}
      requestAnimationFrame(turn);
    };
    requestAnimationFrame(turn);
  }
  const missions=planets.map(p=>{try{return JSON.parse(storage?.getItem(`umm.mission@${p.id}`))?.met??[];}catch{return[];}});
  const totalMet=missions.reduce((sum,met)=>sum+new Set(met).size,0);
  const rankCount=planets.filter(p=>rankOf(rankScoreOn(storage,p.id)).index===RANKS.length-1).length;   // 1급(행성의 지배자)이 된 행성: 계급 점수 기준
  const totalExplored=planets.reduce((sum,p)=>sum+readPlanetMap(storage,p.id).paint.size,0);   // 모든 행성에서 밝힌 칸 (행성 칸의 '밝힌 칸 N개'와 같은 셈)
  // 통계 칸: 결과 화면 카드처럼 네모 상자 안에 이름(위) · 숫자(아래), 가운데 정렬 (2026-12-05)
  root.querySelector('.home-summary').innerHTML=`<div><span>만난 외계인</span><b>${totalMet}명</b></div><div><span>생성된 행성 개수</span><b>${planets.length}개</b></div><div><span>정복한 행성 개수</span><b>${rankCount}개</b></div><div><span>밝힌 칸 수</span><b>${totalExplored.toLocaleString('en-US')}개</b></div>`;
  fit();place();   // 통계 상자가 채워진 뒤 높이를 다시 재서 행성계 크기를 맞춘다
  globalThis.document?.fonts?.ready?.then(()=>{if(root.isConnected){fit();place();}});   // 글꼴이 늦게 와서 글 높이가 바뀌어도 다시 맞춘다
  const modal=root.querySelector('.home-share-modal');
  root.querySelector('.home-share').addEventListener('click',async()=>{
    modal.hidden=false;modal.innerHTML='<div class="home-share-card"><button type="button" class="home-share-close x-close" aria-label="공유 창 닫기">×</button><h2>내 행성계 공유하기</h2><div class="home-qr" aria-label="공유 QR 코드"></div><label for="home-share-link">공유 링크</label><div class="home-link-row"><input id="home-share-link" readonly><button type="button" class="home-copy">링크 복사</button></div><p class="home-share-status" role="status"></p></div>';
    const link=modal.querySelector('input'),status=modal.querySelector('.home-share-status'),qr=modal.querySelector('.home-qr');
    try {
      link.value=await makeShareUrl(storage);await renderQr(qr,link.value);
    } catch {
      qr.classList.add('error');qr.textContent='QR 코드를 표시할 수 없습니다.';
      status.textContent='QR 생성에 실패했습니다. 링크를 복사해 공유해주세요.';
    }
    modal.querySelector('.home-copy').onclick=async()=>{try{await navigator.clipboard.writeText(link.value);status.textContent='링크를 복사했습니다.';}catch{link.select();status.textContent='링크를 선택해 복사해주세요.';}};
    modal.querySelector('.home-share-close').onclick=()=>{modal.hidden=true;};
  });
  root.querySelector('.home-reset').addEventListener('click',()=>onReset?.());
  // 행성계 튜토리얼: 처음 / 첫 탐험 뒤 / 행성 2개 이상일 때 한 번씩 (home-tour.js)
  startHomeTour({root,storage,planets:planets.length,met:totalMet});
  return root;
}
