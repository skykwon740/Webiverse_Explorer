import {lookCanvas} from './alien-looks.js';
import { N, DEG, RAD, vec, cellOf, nearCell, cellVec, nodeCell } from '../core/grid.js';
import { state, PLAN, ROAD, BLDG, ENTERED, routeColor, requestRedraw } from '../core/state.js';
import {camera as view,resizeCamera,setPresentationMode} from './camera.js';
import {currentPlanet} from '../core/planets.js';
import {currentRankScore} from '../core/progress.js';
import {rankOf,RANKS} from '../core/ranks.js';
import {getInterest} from '../core/interests.js';
import {createTrail,advanceTrail,followerSpots,followerCount,helmetColor,tintVisor,shrinkHalf} from './followers.js';
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const fx = document.getElementById('fx'), fctx = fx.getContext('2d');
const PX = 3;
let W, H, img, buf, above;
let CX = 0, CY = 0, targetCX = 0, targetCY = 0, placed = false; // globe centre eases between exploration and results layouts
let familyPreview = null;
export function setFamilyPreview(plan) {
  if(familyPreview===plan)return;
  familyPreview=plan;requestRedraw();
}
const PREVIEW_BLUE='#6fdcff';   // 미리보기 길 = UI 파란색 (--ui, 2026-12-05)
function drawFamilyPreview() {
  if(!familyPreview||familyPreview.from!==state.here)return;
  const points=[familyPreview.from,...familyPreview.path].map(c=>project(cellVec(c)));
  fctx.save();
  fctx.beginPath();
  points.forEach((point,i)=>{
    if(!point)return;
    if(points[i-1])fctx.lineTo(point.x,point.y);
    else fctx.moveTo(point.x,point.y);
  });
  fctx.strokeStyle='#141b22';fctx.lineWidth=2;fctx.stroke();
  fctx.strokeStyle=PREVIEW_BLUE;fctx.lineWidth=.85;fctx.stroke();
  fctx.fillStyle=PREVIEW_BLUE;
  const size=Math.max(.9,Math.min(2,cellPx()*.14));
  points.slice(1).forEach(point=>{
    if(point)fctx.fillRect(point.x-size/2,point.y-size/2,size,size);
  });
  const end=points.at(-1);
  if(end){fctx.beginPath();fctx.arc(end.x,end.y,size*2.3,0,Math.PI*2);fctx.stroke();}
  fctx.restore();
}
const cellPx = () => view.R * Math.PI / 2 / N;
function resize() {
  if (!innerWidth || !innerHeight) return;      // hidden window: wait for the resize event that gives it a size
  W = Math.ceil(innerWidth / PX); H = Math.ceil(innerHeight / PX);
  cv.width = W; cv.height = H;
  const resultsOpen=document.body.classList.contains('results-open');
  const routeSelected=document.body.classList.contains('route-selected');
  setPresentationMode(resultsOpen,W,H,routeSelected);
  targetCX = resultsOpen ? W * (routeSelected ? (W < 400 ? .24 : .30) : .5) : (W - document.getElementById('side').offsetWidth / PX) / 2;
  targetCY = resultsOpen ? H / 2 : (H + document.getElementById('top').offsetHeight / PX) / 2;
  if (!placed) { CX = targetCX; CY = targetCY; placed = true; } // first layout: start in place instead of sliding in from the corner
  const k = PX * (devicePixelRatio || 1);
  fx.width = W * k; fx.height = H * k; fctx.setTransform(k, 0, 0, k, 0, 0); fctx.imageSmoothingEnabled = false;
  img = ctx.createImageData(W, H); buf = new Uint32Array(img.data.buffer); above = new Int32Array(W);
  resizeCamera(W,H);
  requestRedraw();
}
const rgb = h => { const n = parseInt(h.slice(1), 16); return 0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16); };
const BG = rgb('#16161c');
function loadSprite(path,w,h,onLoad=()=>{}) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const image=document.createElement('img');image.onload=()=>{const g=canvas.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(image,0,0,w,h);onLoad();requestRedraw();};
  image.src=new URL(path,import.meta.url);return canvas;
}
// 외계인 생김새는 지금 행성을 따른다 (행성은 그림을 받기 전에 정해진다)
const ALIEN_IDLE=loadSprite('../../assets/alien-idle.png',16,20,()=>{lookCanvas(ALIEN_IDLE,currentPlanet()?.alien);followerSprite=null;});
const ALIEN_AWAKE_SOURCE=loadSprite('../../assets/alien-awake.png',16,20,()=>{lookCanvas(ALIEN_AWAKE_SOURCE,currentPlanet()?.alien);awakeCache.clear();});
// 우주인: 0 = 서 있음, 1·2 = 걷는 중 발을 번갈아 내딛는 두 장
const ASTRONAUT=['astronaut','astronaut-walk1','astronaut-walk2'].map(name=>loadSprite(`../../assets/${name}.png`,14,16,()=>helmetCache.clear()));
const WALK_FRAME_MS=140;
const helmetCache=new Map();
// 계급 색 헬멧: 헬멧 유리 칸만 바꾼 우주인을 색·장면마다 한 번씩 만든다
// 행성의 지배자(맨 위 계급) 왕관: 헬멧 위 빈 세 줄(0~2행, 4~9열)에 금색 픽셀로 얹는다
const CROWN=[['#ffe066',[[4,0],[6,0],[7,0],[9,0],[4,1],[5,1],[6,1],[7,1],[8,1],[9,1]]],['#f0a83c',[[4,2],[5,2],[6,2],[7,2],[8,2],[9,2]]]];
function astronautFor(color,frame=0,crown=false) {
  const key=color+'|'+frame+'|'+crown;
  if(helmetCache.has(key))return helmetCache.get(key);
  const source=ASTRONAUT[frame],c=document.createElement('canvas');c.width=source.width;c.height=source.height;
  const g=c.getContext('2d');g.drawImage(source,0,0);
  const pixels=g.getImageData(0,0,c.width,c.height);pixels.data.set(tintVisor(pixels.data,color));
  g.putImageData(pixels,0,0);
  if(crown)for(const [fill,cells] of CROWN){g.fillStyle=fill;for(const [x,y] of cells)g.fillRect(x,y,1,1);}
  helmetCache.set(key,c);return c;
}
// 걷는 동안(남은 걸음이 있거나 방금 한 칸 옮겼을 때)만 두 발을 번갈아 그린다
function walkFrame(now) {
  const walking=state.walkPath.length>0||now-state.lastStep<WALK_FRAME_MS*1.5;
  if(!walking)return 0;
  requestRedraw();
  return 1+Math.floor(now/WALK_FRAME_MS)%2;
}
// 따라다니는 작은 외계인: 가만히 있는 외계인(16×20)을 절반(8×10)으로 줄인 것
let followerSprite=null;
function smallAlien() {
  if(followerSprite)return followerSprite;
  const g=ALIEN_IDLE.getContext('2d'),src=g.getImageData(0,0,ALIEN_IDLE.width,ALIEN_IDLE.height),small=shrinkHalf(src.data,src.width,src.height);
  const c=document.createElement('canvas');c.width=small.width;c.height=small.height;
  c.getContext('2d').putImageData(new ImageData(small.data,small.width,small.height),0,0);
  return followerSprite=c;
}
const trail=createTrail();
const awakeCache=new Map();
function awakeAlien(color) {
  if(awakeCache.has(color))return awakeCache.get(color);
  const c=document.createElement('canvas');c.width=ALIEN_AWAKE_SOURCE.width;c.height=ALIEN_AWAKE_SOURCE.height;
  const g=c.getContext('2d');g.drawImage(ALIEN_AWAKE_SOURCE,0,0);const pixels=g.getImageData(0,0,c.width,c.height),n=parseInt(color.slice(1),16),t=[n>>16&255,n>>8&255,n&255];
  for(let i=0;i<pixels.data.length;i+=4){const r=pixels.data[i],green=pixels.data[i+1],b=pixels.data[i+2];if(r>green*1.08&&r>b*1.05&&pixels.data[i+3]){const k=(r+green+b)/(3*255);pixels.data[i]=Math.round(t[0]*k);pixels.data[i+1]=Math.round(t[1]*k);pixels.data[i+2]=Math.round(t[2]*k);}}
  g.putImageData(pixels,0,0);awakeCache.set(color,c);return c;
}
// 여러 루트가 겹친 칸은 첫 루트 색
function colorForCell(cell) {
  const roots=state.cellRootSets?.[cell]??[],root=roots.length?roots[0]:state.cellRoots[cell];
  return root>=0?(state.journeys[root]?.color||routeColor(root)):'#45acd4';
}
const routePalettes=new Map();
function colorPalette(hex) {
  if(routePalettes.has(hex))return routePalettes.get(hex);
  const n=parseInt(hex.slice(1),16),base=[n>>16&255,n>>8&255,n&255];
  const shades=[.56,.76,1,1.24].map(k=>{const c=base.map(v=>Math.round(k<1?v*k:v+(255-v)*(k-1)/.24));return rgb('#'+c.map(v=>v.toString(16).padStart(2,'0')).join(''));});
  routePalettes.set(hex,shades);return shades;
}
const PAL = [
  ['#1c262e', '#243039', '#2c3a45', '#354552'],   // unknown (그릴 때 지금 행성의 땅 색으로 바꾼다)
  ['#2f8fb5', '#45acd4', '#6fdcff', '#9be8ff'],   // road not walked yet: UI colour
  ['#2f8fb5', '#45acd4', '#6fdcff', '#9be8ff'],   // walked road: UI colour
  ['#a4482a', '#c85f34', '#f08a4b', '#f6ad70'],   // building
  ['#2f8fb5', '#45acd4', '#6fdcff', '#9be8ff'],   // entered building (+flag): UI colour
  ['#c4c8cc', '#dcdfe2', '#f2f3f4', '#ffffff'],   // route guide, blinking over whatever is below
  ['#5a6068', '#6e747c', '#868c94', '#a0a6ae'],   // route guide, off beat
].map(p => p.map(rgb));
const L = (() => { const v = [-0.45, 0.55, 0.7], m = Math.hypot(...v); return v.map(x => x / m); })();

function makeSprite(rows, colors, ring) {
  const pad = ring ? 1 : 0, c = document.createElement('canvas');
  c.width = rows[0].length + pad * 2; c.height = rows.length + pad * 2;
  const g = c.getContext('2d');
  const each = fn => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) fn(x + pad, y + pad, ch); }));
  if (ring) { g.fillStyle = ring; each((x, y) => { g.fillRect(x-1, y, 3, 1); g.fillRect(x, y-1, 1, 3); }); }
  each((x, y, ch) => { const c = colors[ch]; g.fillStyle = typeof c === 'function' ? c(x, y) : c; g.fillRect(x, y, 1, 1); });
  return c;
}

// 아직 밝혀지지 않은 땅은 행성마다 색이 다르다 (core/planets.js). 모듈을 읽은 뒤에 행성이 정해지므로 그릴 때 맞춘다
let groundOf = null;
function render(now, drawLabels) {
  if (groundOf !== currentPlanet()) { groundOf = currentPlanet(); PAL[0] = groundOf.ground.map(rgb); }
  const resultsOpen=document.body.classList.contains('results-open');
  if(!resultsOpen&&innerWidth<=600) {
    // 좁은 화면: 정보창은 위, 가족 고르기는 아래에 붙는다. 그 사이 빈 곳 가운데에 행성을 둔다
    const actions=document.getElementById('resultActions'),family=document.getElementById('familyPanel');
    const top=Math.max(document.getElementById('top').offsetHeight,actions.hidden?0:actions.getBoundingClientRect().bottom);
    const bottom=!family||family.hidden?innerHeight:Math.max(top,family.getBoundingClientRect().top);
    targetCY=(top+bottom)/PX/2;
  }
  CX += (targetCX-CX)*.24;CY += (targetCY-CY)*.24;
  if(Math.abs(targetCX-CX)>.25||Math.abs(targetCY-CY)>.25)requestRedraw();
  const cx = CX, cy = CY, R = view.R;
  const cl = Math.cos(view.lat*RAD), sl = Math.sin(view.lat*RAD), co = Math.cos(view.lon*RAD), so = Math.sin(view.lon*RAD);
  const px = cellPx();
  const grid = px >= 5;
  const unexploredNodeCells=resultsOpen?new Set(state.nodes.filter(node=>!node.awakened).map(nodeCell)):null;
  const y0 = Math.max(0, Math.floor(cy - R)), y1e = Math.min(H, Math.ceil(cy + R));
  buf.fill(resultsOpen ? 0 : BG); above.fill(-1);   // 결과 화면: 지구본 바깥은 투명 → 뒤의 별밭(.result-stars)이 보인다
  for (let y = y0; y < y1e; y++) {
    const dy = (cy - y - 0.5) / R;
    let left = -1;
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / R, d2 = dx*dx + dy*dy;
      if (d2 > 1) { left = above[x] = -1; continue; }
      const z = Math.sqrt(1 - d2);
      const wy = dy*cl + z*sl, z1 = -dy*sl + z*cl;
      const wx = dx*co + z1*so, wz = -dx*so + z1*co;
      const directCell=resultsOpen?cellOf(wx,wy,wz):-1,c = left >= 0 ? nearCell(left, wx, wy, wz) : resultsOpen?directCell:cellOf(wx,wy,wz);
      const edge = (left >= 0 && left !== c) || (above[x] >= 0 && above[x] !== c);
      left = above[x] = c;
      // 예전 저장의 안내(guide) 칸도 깜빡이지 않고 저장된 종류 그대로 그린다
      let type = state.cells[c];
      const rootType=type===PLAN||type===ROAD||type===BLDG||type===ENTERED;
      const k = y*W + x;
      if (rootType) {
        // 루트 칸은 루트 색 한 가지로 평평하게 (명암·반짝 점·줄무늬 없음). 경계선만 한 단계 어둡게
        const roots=state.cellRootSets?.[c]??(state.cellRoots[c]>=0?[state.cellRoots[c]]:[]);
        const visibleRoots=roots.filter(root=>journeyWasExplored(root));
        const hiddenResultTile=resultsOpen&&(!visibleRoots.length||unexploredNodeCells.has(c)||unexploredNodeCells.has(directCell));
        if(hiddenResultTile)type=0;
        const pal=visibleRoots.length&&!hiddenResultTile?colorPalette(routeColorForRoot(visibleRoots[0])):PAL[type];
        buf[k] = grid && edge ? pal[1] : pal[2]; continue;
      }
      let lv = dx*L[0] + dy*L[1] + z*L[2];
      lv = lv > 0.75 ? 3 : lv > 0.45 ? 2 : lv > 0.1 ? 1 : 0;
      const pal=PAL[type];
      if (grid && edge) { buf[k] = type ? pal[Math.max(0, lv - 1)] : pal[0]; continue; }
      buf[k] = pal[lv];
    }
  }
  fctx.clearRect(0, 0, W, H);
  if (document.body.classList.contains('results-open')) drawResultsAliens(now);
  else {
    drawFamilyPreview();
    drawAliens(now);
    if (state.walker) drawSprite(now);
  }
  ctx.putImageData(img, 0, 0);
  drawLabels();
}
function journeyWasExplored(root) {
  const journey=state.journeys[root];
  return Boolean(journey?.trip?.some(index=>state.nodes[index]?.awakened));
}
function routeColorForRoot(root) { return state.journeys[root]?.color||routeColor(root); }
// 그림 위쪽의 빈(투명) 줄 수. 이름표·하트를 보이는 머리 바로 위에 붙이는 데 쓴다 (그림마다 한 번만 센다)
const emptyTopCache=new WeakMap();
function emptyTop(sprite) {
  if(emptyTopCache.has(sprite))return emptyTopCache.get(sprite);
  let top=0;
  try {
    const {data,width,height}=sprite.getContext('2d').getImageData(0,0,sprite.width,sprite.height);
    top=height;
    for(let y=0;y<height&&top===height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]){top=y;break;}
    if(top===height)return 0;   // 아직 그림을 못 받았다: 세지 않고 다음에 다시
  } catch { return 0; }
  emptyTopCache.set(sprite,top);return top;
}
// Aliens point out from the globe's centre, like ticks around a dial.
function pose(p, n) {
  const px=cellPx(),s=px>=28?2:1,cell=nodeCell(n),color=colorForCell(cell);
  const sprite=n.awakened?awakeAlien(color):ALIEN_IDLE;
  const sx = (p.x - CX) / view.R, sy = (p.y - CY) / view.R;
  const ax = sx, ay = sy * 0.8 - p.z * 0.6, m = Math.hypot(ax, ay);
  const ux = m < 1e-3 ? 0 : ax / m, uy = m < 1e-3 ? -1 : ay / m;
  const off = -px * 0.25;              // foot of the building sits inside its tile
  // head: 발에서 보이는 머리 꼭대기까지 (그림 위 빈 줄은 뺀다)
  return { s, ux, uy, sprite, h: sprite.height * s, head: (sprite.height - emptyTop(sprite)) * s, bx: p.x + ux * off, by: p.y + uy * off };
}
// 관심(하트)·메모(말풍선) 표시: 머리와 단어 이름표 사이에 나란히 (외계인 머리 → 하트·말풍선 → 이름표).
// 탐험 화면에서는 이름표와 함께 HTML로(ui/results.js), 결과 화면에서는 캔버스 이름표 위에 그린다.
// 그림 한 칸 = 화면 2px (외계인은 3px)
const HEART=loadSprite('../../assets/heart.png',9,8,()=>{});
const MEMO=loadSprite('../../assets/memo-bubble.png',11,10,()=>{});
export const MARK_PIXEL=2;
export const MARKS={heart:{src:'assets/heart.png',w:9,h:8},memo:{src:'assets/memo-bubble.png',w:11,h:10}};
export const marksOf=n=>{const v=getInterest(n);return [v.heart&&'heart',v.memo.trim()&&'memo'].filter(Boolean);};
// 표시가 있으면 이름표를 이만큼(화면 px) 올리고 그 아래에 표시를 둔다: 가장 큰 그림 높이 + 위아래 2px
export const MARKS_LIFT=Math.max(...Object.values(MARKS).map(m=>m.h))*MARK_PIXEL+2;
const SPRITE_OF={heart:HEART,memo:MEMO};
// 결과 화면: 바닥선(cx, bottom) 위에 똑바로 나란히 (이름표는 그 위)
function drawMarksAt(marks,cx,bottom) {
  const k=MARK_PIXEL/PX,space=3/PX,total=marks.reduce((w,m)=>w+MARKS[m].w*k,0)+space*(marks.length-1);
  let x=cx-total/2;
  fctx.save();fctx.imageSmoothingEnabled=false;
  // 말풍선은 아래 꼬리(2칸)만큼 내려서 몸통이 하트와 같은 높이에 오게
  for(const m of marks){const {w,h}=MARKS[m],drop=m==='memo'?2*k:0;fctx.drawImage(SPRITE_OF[m],x,bottom-h*k+drop,w*k,h*k);x+=w*k+space;}
  fctx.restore();
}
// sprites go on a finer layer so their pixel blocks rotate cleanly
function place(img, x, y, ux, uy, s, ax) {
  fctx.save();
  fctx.translate(x, y); fctx.rotate(Math.atan2(ux, -uy));
  fctx.drawImage(img, -ax * s, -img.height * s, img.width * s, img.height * s);
  fctx.restore();
}
function drawAliens(now) {
  const list = [];
  for (const n of state.nodes) {
    const p = project(vec(n.lat, n.lon));
    if (p && p.x > -60 && p.y > -60 && p.x < W + 60 && p.y < H + 60) list.push([p, n]);
  }
  list.sort((a, b) => a[0].z - b[0].z);   // limb first, so the ones facing the camera overlap them
  for (const [p, n] of list) {
    const { s, ux, uy, sprite, h, bx, by } = pose(p, n);
    const jumping=state.alienJumpAt&&now-state.alienJumpAt<760?Math.abs(Math.sin((now-state.alienJumpAt)/760*Math.PI))*cellPx()*.33:0;
    place(sprite,bx,by-jumping,ux,uy,s,sprite.width/2);
  }
}
// Results retain the encountered alien sprites and labels, but never the astronaut.
function drawResultsAliens(now) {
  const list=[];
  for(const node of state.nodes){if(!node.awakened)continue;const p=project(vec(node.lat,node.lon));if(p&&p.x>-60&&p.y>-60&&p.x<W+60&&p.y<H+60)list.push([p,node]);}
  list.sort((a,b)=>a[0].z-b[0].z);
  for(const [p,node] of list){
    const {s,ux,uy,sprite,h,head,bx,by}=pose(p,node);
    const jump=state.alienJumpAt&&now-state.alienJumpAt<760?Math.abs(Math.sin((now-state.alienJumpAt)/760*Math.PI))*cellPx()*.33:0;
    place(sprite,bx,by-jump,ux,uy,s,sprite.width/2);
    // 이름표: 탐험 화면의 .lb와 같은 모양 (머리 위, 배경색 상자, Galmuri11 12px, 가 본 곳은 하늘색·아니면 주황)
    const label=node.t.length>12?node.t.slice(0,11)+'…':node.t,reach=head+1,lx=bx+ux*reach,ly=by+uy*reach;
    const entered=state.cells[nodeCell(node)]===ENTERED;
    fctx.save();fctx.font=`${12/PX}px 'Galmuri11',monospace`;fctx.textAlign='center';fctx.textBaseline='middle';
    const marks=marksOf(node),w=fctx.measureText(label).width+6/PX,hgt=16/PX,bottom=ly-(marks.length?MARKS_LIFT/PX:0);
    fctx.fillStyle='#16161c';fctx.fillRect(lx-w/2,bottom-hgt,w,hgt);
    fctx.fillStyle=entered?'#6fdcff':'#f08a4b';fctx.fillText(label,lx,bottom-hgt/2+.2/PX);fctx.restore();
    if(marks.length)drawMarksAt(marks,lx,ly);
  }
}
function drawAlienSnapshot(target,x,y,node,width=32,height=40) {
  const cell=nodeCell(node),sprite=node.awakened?awakeAlien(colorForCell(cell)):ALIEN_IDLE;
  target.save();target.imageSmoothingEnabled=false;target.drawImage(sprite,x-width/2,y,width,height);target.restore();
}
function drawSprite(now) {
  const rank=rankOf(currentRankScore()).index,s=cellPx()>=28?2:1,feet=cellPx()*0.25;
  advanceTrail(trail,state.walker,state.facing);
  const p=project(state.walker),followers=[];
  followerSpots(trail,state.walker,followerCount(rank)).forEach(v=>{const q=project(v);if(q)followers.push(q);});
  const stand=(img,q)=>{
    fctx.save();
    fctx.translate(Math.round(q.x),Math.round(q.y+feet));
    fctx.scale(state.facing,1);
    fctx.drawImage(img,-img.width*s/2,-img.height*s,img.width*s,img.height*s);
    fctx.restore();
  };
  // 화면에서 위쪽(먼 쪽)에 선 쪽을 먼저 그려 아래쪽이 위에 겹친다
  const small=followers.length?smallAlien():null;
  followers.filter(q=>!p||q.y<p.y).forEach(q=>stand(small,q));
  if(p)stand(astronautFor(helmetColor(rank),walkFrame(now),rank===RANKS.length-1),p);
  followers.filter(q=>p&&q.y>=p.y).forEach(q=>stand(small,q));
}
function project(w) {
  const cl = Math.cos(view.lat*RAD), sl = Math.sin(view.lat*RAD), co = Math.cos(view.lon*RAD), so = Math.sin(view.lon*RAD);
  const x1 = w[0]*co - w[2]*so, z1 = w[0]*so + w[2]*co;
  const y = w[1]*cl - z1*sl, z = w[1]*sl + z1*cl;
  if (z < 0.05) return null;
  return { x: CX + x1*view.R, y: CY - y*view.R, z };
}
function unproject(sx, sy) {           // screen px → cell id (or -1)
  const dx = (sx / PX - CX) / view.R, dy = (CY - sy / PX) / view.R, d2 = dx*dx + dy*dy;
  if (d2 > 1) return -1;
  const z = Math.sqrt(1 - d2);
  const cl = Math.cos(view.lat*RAD), sl = Math.sin(view.lat*RAD), co = Math.cos(view.lon*RAD), so = Math.sin(view.lon*RAD);
  const wy = dy*cl + z*sl, z1 = -dy*sl + z*cl;
  return cellOf(dx*co + z1*so, wy, -dx*so + z1*co);
}

// The ending card uses the same live globe as the exploration view, including its sprites.
function drawGlobeSnapshot(target, x, y, size) {
  const radius = view.R + 8, sx = CX - radius, sy = CY - radius, side = radius * 2;
  const g = target.getContext('2d');
  g.save();
  g.beginPath();g.arc(x + size/2, y + size/2, size/2, 0, Math.PI*2);g.clip();
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, sx, sy, side, side, x, y, size, size);
  const scale = PX * (devicePixelRatio || 1);
  g.drawImage(fx, sx*scale, sy*scale, side*scale, side*scale, x, y, size, size);
  g.restore();
  g.strokeStyle='#6fdcff';g.lineWidth=4;g.beginPath();g.arc(x+size/2,y+size/2,size/2,0,Math.PI*2);g.stroke();   // 탐험 카드: 사이트 하늘색(--ui) 테두리
}

export { cv, PX, resize, cellPx, render, pose, project, unproject, drawGlobeSnapshot, drawAlienSnapshot };
