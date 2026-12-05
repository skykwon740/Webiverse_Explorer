// 홈화면 = 행성계 (팀 결정: 홈화면 · 잠금된 새로운 행성 · 행성마다 진행도 · 행성계 마지막 페이지).
// 처음 들어올 때와 탐험을 마친 뒤에 같은 화면을 본다. 행성에는 지금까지 걸어온 길이 무늬로 남는다.
import {createStarfield} from './stars.js';
import {planetList,isUnlocked,metOn,rankScoreOn,canAddPlanet,addPlanet} from '../core/planets.js';
import {readPlanetMap} from '../core/planet-map.js';
import {RANKS,rankOf,gaugeSegments} from '../core/ranks.js';
import {cellOf,cellVec,ll} from '../core/grid.js';

const SIZE=64;                                    // 행성 그림 한 변(픽셀). 화면에서는 크게 늘려 픽셀이 보이게 그린다
const RAD=Math.PI/180;
const LIGHT=(()=>{const v=[-0.45,0.55,0.7],m=Math.hypot(...v);return v.map(x=>x/m);})();   // 렌더러와 같은 빛 방향
const LOCK=['..xxxx..','.x....x.','.x....x.','xxxxxxxx','xxxooxxx','xxxooxxx','xxxxxxxx'];

// 행성 하나: 아직 밝혀지지 않은 땅은 행성 색 명암, 걸어온 칸은 루트 색. 잠긴 행성은 어둡게 + 자물쇠
// spin: 경도를 이만큼 돌려 그린다(°). 행성계에서 행성이 천천히 돈다 (피드백 11/30-11)
export function drawPlanet(canvas,planet,{paint=new Map(),here=-1}={},locked=false,spin=0) {
  const g=canvas.getContext('2d'),image=g.createImageData(SIZE,SIZE),px=image.data;
  const [lat,lon0]=here>=0?ll(cellVec(here)):[20,-30],lon=lon0+spin;
  const cl=Math.cos(lat*RAD),sl=Math.sin(lat*RAD),co=Math.cos(lon*RAD),so=Math.sin(lon*RAD);
  const shade=planet.ground.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  const r=SIZE/2-1;
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++) {
    const dx=(x+.5-SIZE/2)/r,dy=(SIZE/2-y-.5)/r,d2=dx*dx+dy*dy;
    if(d2>1)continue;
    const z=Math.sqrt(1-d2),wy=dy*cl+z*sl,z1=-dy*sl+z*cl,wx=dx*co+z1*so,wz=-dx*so+z1*co;
    const light=dx*LIGHT[0]+dy*LIGHT[1]+z*LIGHT[2],level=light>.75?3:light>.45?2:light>.1?1:0;
    const cell=cellOf(wx,wy,wz),color=paint.get(cell);
    // 땅 무늬: 칸마다 정해진 얼룩. 행성이 돌 때 무늬가 함께 돌아 회전이 보인다
    const spot=(Math.imul(cell+planet.id*977,2654435761)>>>0)%7<2?1:0;
    let rgb=color&&!locked?[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)):shade[Math.max(0,level-spot)];
    if(locked)rgb=rgb.map(v=>Math.round(v*.55));
    const k=(y*SIZE+x)*4;px[k]=rgb[0];px[k+1]=rgb[1];px[k+2]=rgb[2];px[k+3]=255;
  }
  g.putImageData(image,0,0);
  if(locked) {
    g.fillStyle='#9aa7ae';
    const ox=SIZE/2-4,oy=SIZE/2-4;
    LOCK.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='x')g.fillRect(ox+i,oy+j,1,1);}));
  }
}

function meter(met,score) {
  return `<span class="home-meter" aria-hidden="true">${gaugeSegments(score).map(s=>
    `<span style="flex-grow:${s.to-s.from};--c:${s.rank.visor}"><i style="width:${(s.fill*100).toFixed(1)}%"></i></span>`).join('')}</span>
    <small>만난 외계인 ${met}명</small>`;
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

export function createHome({storage,onEnter}) {
  document.body.classList.add('at-home');
  const root=document.createElement('main');
  root.id='home';root.setAttribute('aria-labelledby','homeTitle');
  root.innerHTML=`<canvas class="home-stars" aria-hidden="true"></canvas>
    <h1 id="homeTitle">행성계</h1>
    <p class="home-hint">탐험할 행성을 선택하라. 행성에 마우스를 올리면 멈춘다.</p>
    <div class="home-system"><div class="home-space"><span class="home-sun" aria-hidden="true"></span><ol class="home-planets"></ol></div></div>`;
  document.body.append(root);
  const list=root.querySelector('.home-planets'),space=root.querySelector('.home-space'),system=root.querySelector('.home-system'),spinning=[];
  const planets=planetList(storage),slots=[];
  for(const planet of planets) {
    const open=isUnlocked(storage,planet.id),met=metOn(storage,planet.id);
    const score=rankScoreOn(storage,planet.id),rank=rankOf(score).rank;
    const item=document.createElement('li'),button=document.createElement('button');
    button.type='button';button.className='home-planet';button.dataset.id=String(planet.id);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;canvas.setAttribute('aria-hidden','true');
    button.append(canvas);
    // 잠금 조건에는 바로 앞 행성 이름을 표시한다.
    button.insertAdjacentHTML('beforeend',open
      ?`<b>${planet.name}</b><span class="home-rank">${rank.name}</span>${meter(met,score)}`
      :`<b>${planet.name}</b><span class="home-lock">잠김</span><small>${planets[planets.indexOf(planet)-1]?.name}에서 ‘${RANKS.at(-1).name}’ 달성 시 개방</small>`);
    if(open)button.addEventListener('click',()=>onEnter(planet.id));
    else button.setAttribute('aria-disabled','true');
    const map=open?readPlanetMap(storage,planet.id):undefined;
    drawPlanet(canvas,planet,map,!open);
    spinning.push({canvas,planet,map,locked:!open,speed:5+planet.id%3*1.5});
    item.className='home-slot';item.append(button);list.append(item);slots.push(item);
  }
  // [+ 새 행성]: 마지막 행성에서 '행성의 지배자'가 되면 눌러서 행성을 끝없이 더할 수 있다 (사용자 결정 2026-12-01)
  // 가장 바깥 궤도를 함께 돈다
  const addItem=document.createElement('li'),add=document.createElement('button'),last=planets.at(-1);
  add.type='button';add.className='home-planet home-add';
  const ready=canAddPlanet(storage);
  add.innerHTML=`<span class="home-plus" aria-hidden="true">+</span><b>새 행성</b>`+(ready
    ?`<small>눌러서 새 행성을 만든다</small>`
    :`<span class="home-lock">잠김</span><small>${last.name}에서 ‘${RANKS.at(-1).name}’ 달성 시 만들 수 있다</small>`);
  if(ready)add.addEventListener('click',()=>{
    const made=addPlanet(storage);if(!made)return;
    root.remove();const again=createHome({storage,onEnter});
    again.querySelector(`.home-planet[data-id="${made.id}"]`)?.focus();
  });
  else add.setAttribute('aria-disabled','true');
  addItem.className='home-slot';addItem.append(add);list.append(addItem);slots.push(addItem);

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
    const avail=Math.max(320,(globalThis.innerWidth||1200)-32),availH=Math.max(320,(globalThis.innerHeight||800)-130);
    const k=Math.max(.5,Math.min(1,avail/layout.width,availH/layout.height));
    system.style.width=layout.width*k+'px';system.style.height=layout.height*k+'px';space.style.transform=`scale(${k})`;
  };
  let t=0;
  const place=()=>{
    if(root.classList.contains('home-flat')){slots.forEach(s=>{s.style.transform=s.style.zIndex=s.style.filter='';});return;}
    layout.orbits.forEach((o,i)=>{
      const p=orbitPoint(o,t),s=slots[i];
      s.style.transform=`translate(${cx+p.x}px,${cy+p.y}px) scale(${p.scale.toFixed(3)})`;
      s.style.zIndex=String(p.z);s.style.setProperty('--light',p.light.toFixed(2));
    });
  };
  fit();place();
  const onResize=()=>{if(!root.isConnected){globalThis.removeEventListener?.('resize',onResize);return;}fit();place();};
  globalThis.addEventListener?.('resize',onResize);
  // 마우스를 올리거나 키보드로 고른 동안 멈춘다
  let held=0,focused=false;
  list.addEventListener('pointerover',e=>{if(e.target.closest?.('.home-planet'))held=1;});
  list.addEventListener('pointerout',e=>{if(!e.relatedTarget?.closest?.('.home-planet'))held=0;});
  root.addEventListener('focusin',e=>{focused=!!e.target.closest?.('.home-planet');});
  root.addEventListener('focusout',()=>{focused=false;});

  // 행성이 제자리에서 돌고(자전) 해 둘레를 돈다(공전). 움직임 줄이기 설정이면 둘 다 멈춘다
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(!still&&typeof requestAnimationFrame==='function') {
    let lastSpin=0,prev=performance.now();const t0=prev;
    const turn=now=>{
      if(!root.isConnected)return;
      const dt=Math.min(.1,(now-prev)/1000);prev=now;
      if(!held&&!focused){t+=dt;place();}
      if(now-lastSpin>=80){lastSpin=now;const s=(now-t0)/1000;spinning.forEach(p=>drawPlanet(p.canvas,p.planet,p.map,p.locked,s*p.speed));}
      requestAnimationFrame(turn);
    };
    requestAnimationFrame(turn);
  }
  const stars=root.querySelector('.home-stars');
  createStarfield(stars);   // 탐험 결과 화면과 같은 별밭 (일부 반짝임)
  return root;
}
