import {lookCanvas} from './alien-looks.js';
import { N, DEG, RAD, vec, cellOf, nearCell, cellVec, nodeCell, CELL_COUNT } from '../core/grid.js';
import { state, PLAN, ROAD, BLDG, ENTERED, routeColor, requestRedraw } from '../core/state.js';
import {camera as view,resizeCamera,setPresentationMode} from './camera.js';
import {currentPlanet} from '../core/planets.js';
import {currentRankScore} from '../core/progress.js';
import {rankOf,RANKS} from '../core/ranks.js';
import {getInterest} from '../core/interests.js';
import {createTrail,advanceTrail,followerSpots,followerCount,helmetColor,tintVisor,shrinkHalf} from './followers.js';
import {createSpace,planetGround,bayer,hash,rgbHsl,hexRgb,mixRgb,pack,cssRgb} from './art.js';
import {astronautFrames,alienFrames} from './sprites.js';
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const fx = document.getElementById('fx'), fctx = fx.getContext('2d');
const PX = 2;   // 고화질 픽셀 시안(2026-12-07): 그림 한 칸 = 화면 2px (예전 3px)
let W, H, img, buf, above, seam, gimg, gbuf;
// 시안: 지구본 뒤에 우주 배경, 위에 길 빛 번짐 층을 둔다. 장식이라 만들지 못해도 게임은 그대로 돈다
const spaceCv=document.createElement('canvas'),glowCv=document.createElement('canvas');
spaceCv.id='space';glowCv.id='glow';
cv.before?.(spaceCv);cv.after?.(glowCv);
let space=null,gctx=null;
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
  img = ctx.createImageData(W, H); buf = new Uint32Array(img.data.buffer); above = new Int32Array(W); seam = new Uint8Array(W);
  try {
    glowCv.width = W; glowCv.height = H; gctx = glowCv.getContext('2d');
    gimg = gctx.createImageData(W, H); gbuf = new Uint32Array(gimg.data.buffer);
    const hue=rgbHsl(hexRgb((currentPlanet()??{ground:['','','#22303a']}).ground[2]))[0];
    space ??= createSpace(spaceCv,{seed:currentPlanet()?.id??1,hue:hue+150});   // 성운은 행성 색의 반대쪽 색
    space.resize(W,H);
  } catch { space=null;gbuf=null; }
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
// 외계인 생김새는 지금 행성을 따른다. 그림은 코드로 찍고(world/sprites.js) 행성이 정해진 뒤 처음 쓸 때 만든다
let alienSet=null,alienSetKey;
function aliens() {
  // currentPlanet()은 부를 때마다 새 객체를 준다 → 번호와 생김새 값으로 같은 행성인지 본다
  const planet=currentPlanet(),key=planet?planet.id+'|'+JSON.stringify(planet.alien):'';
  if(alienSet&&alienSetKey===key)return alienSet;
  alienSet=alienFrames();alienSetKey=key;
  Object.values(alienSet).flat().forEach(c=>lookCanvas(c,planet?.alien));
  awakeCache.clear();followerSprites=null;
  return alienSet;
}
// 우주인: 숨쉬기 4장 · 걷기 8장. 헬멧 유리만 계급 색으로 바꾼 것을 색·장면마다 한 번씩 만든다
// 행성의 지배자(맨 위 계급)는 안테나 대신 금색 왕관을 쓴다
const WALK_FRAME_MS=85,IDLE_FRAME_MS=280;
const suits=new Map(),helmetCache=new Map();
function astronautFor(color,kind,frame,crown=false) {
  const key=color+'|'+kind+'|'+frame+'|'+crown;
  if(helmetCache.has(key))return helmetCache.get(key);
  if(!suits.has(crown))suits.set(crown,astronautFrames(crown));
  const source=suits.get(crown)[kind][frame],c=document.createElement('canvas');c.width=source.width;c.height=source.height;
  const g=c.getContext('2d');g.drawImage(source,0,0);
  const pixels=g.getImageData(0,0,c.width,c.height);pixels.data.set(tintVisor(pixels.data,color));
  g.putImageData(pixels,0,0);
  helmetCache.set(key,c);return c;
}
// 걷는 동안(남은 걸음이 있거나 방금 한 칸 옮겼을 때)은 걷기 8장, 서 있으면 숨쉬기 4장
const isWalking=now=>state.walkPath.length>0||now-state.lastStep<WALK_FRAME_MS*2.5;
function walkFrame(now) {
  if(!isWalking(now))return ['idle',Math.floor(now/IDLE_FRAME_MS)%4];
  requestRedraw();
  return ['walk',Math.floor(now/WALK_FRAME_MS)%8];
}
// 따라다니는 작은 외계인: 잠든 외계인을 절반으로 줄인 것 (보통 · 납작 두 장으로 통통 튄다)
let followerSprites=null;
function smallAlien(frame=0) {
  if(!followerSprites)followerSprites=[0,3].map(i=>{
    const big=aliens().sleep[i],g=big.getContext('2d'),src=g.getImageData(0,0,big.width,big.height),small=shrinkHalf(src.data,src.width,src.height);
    const c=document.createElement('canvas');c.width=small.width;c.height=small.height;
    c.getContext('2d').putImageData(new ImageData(small.data,small.width,small.height),0,0);
    return c;
  });
  return followerSprites[frame];
}
const trail=createTrail();
// 깨어난 외계인: 분홍(꽃·볼)을 루트 색으로 물들인 것을 색마다 한 번씩 만든다 → {awake:[3장], blink:[3장]}
const awakeCache=new Map();
function awakeSet(color) {
  if(awakeCache.has(color))return awakeCache.get(color);
  const n=parseInt(color.slice(1),16),t=[n>>16&255,n>>8&255,n&255];
  const tint=source=>{
    const c=document.createElement('canvas');c.width=source.width;c.height=source.height;
    const g=c.getContext('2d');g.drawImage(source,0,0);const pixels=g.getImageData(0,0,c.width,c.height);
    for(let i=0;i<pixels.data.length;i+=4){const r=pixels.data[i],green=pixels.data[i+1],b=pixels.data[i+2];if(r>green*1.08&&r>b*1.05&&pixels.data[i+3]){const k=(r+green+b)/(3*255);pixels.data[i]=Math.round(t[0]*k);pixels.data[i+1]=Math.round(t[1]*k);pixels.data[i+2]=Math.round(t[2]*k);}}
    g.putImageData(pixels,0,0);return c;
  };
  const set={awake:aliens().awake.map(tint),blink:aliens().blink.map(tint)};
  awakeCache.set(color,set);return set;
}
const awakeAlien=color=>awakeSet(color).awake[1];
// 외계인마다 박자를 달리해 한꺼번에 움직이지 않게 한다
const beatOf=n=>hash(Math.round((n.lat+90)*1000)*31+Math.round((n.lon+180)*1000))*4000;
function alienFrame(n,color,now) {
  const t=now+beatOf(n);
  if(!n.awakened)return aliens().sleep[Math.floor(t/640)%4];          // 잠: 느린 숨
  const set=awakeSet(color),shape=[1,1,0,1,2,2,1,1][Math.floor(t/150)%8];   // 깨어남: 통통 튀고 가끔 눈을 깜빡인다
  return (t%3400<150?set.blink:set.awake)[shape];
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
// 시안: 땅은 8단 색 계단(그림자는 차갑게, 빛은 따뜻하게) + 디더로 칠하고, 칸마다 높낮이·얼룩을 준다.
// ground[얼룩][대기 0~2][명암 0~7] = 색, terrain[칸] = 높낮이(-2~2), patch[칸] = 얼룩 0·1
let groundOf = null, ground = null, terrain = null, patch = null, atmo = [140,200,255];
function prepareGround(planet) {
  groundOf = planet; PAL[0] = planet.ground.map(rgb);
  const made = planetGround(planet, cellVec, CELL_COUNT);
  ({atmo, terrain, patch} = made);
  ground = made.tones.map(tone=>tone.map(level=>level.map(pack)));
}
function render(now, drawLabels) {
  if (groundOf !== currentPlanet()) prepareGround(currentPlanet());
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
  const grid = px >= 7.5;
  const unexploredNodeCells=resultsOpen?new Set(state.nodes.filter(node=>!node.awakened).map(nodeCell)):null;
  const y0 = Math.max(0, Math.floor(cy - R)), y1e = Math.min(H, Math.ceil(cy + R));
  buf.fill(0); above.fill(-1); seam.fill(0);   // 지구본 바깥은 투명 → 뒤의 우주 배경(탐험) · 별밭(결과)이 보인다
  if (gbuf) gbuf.fill(0);
  for (let y = y0; y < y1e; y++) {
    const dy = (cy - y - 0.5) / R;
    let left = -1, seamLeft = 0;
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / R, d2 = dx*dx + dy*dy;
      if (d2 > 1) { left = above[x] = -1; seamLeft = seam[x] = 0; continue; }
      const z = Math.sqrt(1 - d2);
      const wy = dy*cl + z*sl, z1 = -dy*sl + z*cl;
      const wx = dx*co + z1*so, wz = -dx*so + z1*co;
      const directCell=resultsOpen?cellOf(wx,wy,wz):-1,c = left >= 0 ? nearCell(left, wx, wy, wz) : resultsOpen?directCell:cellOf(wx,wy,wz);
      const edge = (left >= 0 && left !== c) || (above[x] >= 0 && above[x] !== c);
      const bevel = !edge && (seamLeft || seam[x]);   // 칸 가장자리 바로 안쪽(왼쪽·위): 빛 받는 모서리
      left = above[x] = c; seamLeft = seam[x] = edge ? 1 : 0;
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
        else {
          const pal=visibleRoots.length?colorPalette(routeColorForRoot(visibleRoots[0])):PAL[type];
          buf[k] = grid && edge ? pal[1] : pal[2];
          if (gbuf) gbuf[k] = pal[2];                 // 길은 스스로 빛난다: 빛 번짐 층에 같은 색을 남긴다
          continue;
        }
      }
      const lit = dx*L[0] + dy*L[1] + z*L[2];
      if (type) {   // 예전 저장에만 남은 종류: 예전 4단 명암 그대로
        const lv = lit > 0.75 ? 3 : lit > 0.45 ? 2 : lit > 0.1 ? 1 : 0, pal = PAL[type];
        buf[k] = grid && edge ? pal[Math.max(0, lv - 1)] : pal[lv]; continue;
      }
      const f = lit < -.2 ? 0 : lit > .95 ? 1 : (lit + .2) / 1.15, d = bayer(x, y);
      let shade = Math.floor(f*5.3 + d*.6 + .2) + 1 + terrain[c];   // 디더는 명암이 바뀌는 띠에서만 보이게 약하게
      if (grid) { if (edge) shade -= 2; else if (bevel && f > .22) shade += 1; }
      const rim = (1 - z) * (1 - z) * (.3 + .7*f);   // 가장자리로 갈수록 대기가 비친다
      // 맨 바깥 한두 칸은 빛 받는 쪽에서 밝은 초승달 테두리가 된다
      buf[k] = ground[patch[c]][rim > .86 + d*.1 && f > .45 ? 3 : rim > .6 + d*.2 ? 2 : rim > .27 + d*.2 ? 1 : 0][shade < 0 ? 0 : shade > 7 ? 7 : shade];
    }
  }
  ctx.putImageData(img, 0, 0);
  if (gbuf) gctx.putImageData(gimg, 0, 0);
  drawBackdrop(now);
  drawFx(now, false);
  drawLabels();
}
// 캐릭터·빛·입자 층. tick=true 는 배경 박자(숨쉬기·반짝임)로 다시 그리는 것: 이때만 새 입자를 낸다
function drawFx(now, tick) {
  fctx.clearRect(0, 0, W, H);
  if (document.body.classList.contains('results-open')) { drawResultsAliens(now); return; }
  drawFamilyPreview();
  drawAliens(now, tick);
  if (state.walker) drawSprite(now, tick);
  drawParticles(now);
}
// 우주 배경: 별·성운(지구본을 돌리면 겹마다 다르게 흐른다) + 왼쪽 위의 해 + 행성을 감싸는 대기 빛
function drawBackdrop(now) {
  if (!space) return;
  space.draw(now, view.lon*1.8, -view.lat*1.8);
  const g = space.context, R = view.R, top = document.getElementById('top').offsetHeight / PX;
  g.globalCompositeOperation = 'lighter';
  const sx = Math.round(W*.085), sy = Math.round(top + H*.11), pulse = .5 + .5*Math.sin(now/900);
  const wash = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H)*.75);
  wash.addColorStop(0, 'rgba(255,170,90,.22)'); wash.addColorStop(.25, 'rgba(255,120,80,.07)'); wash.addColorStop(1, 'rgba(255,120,80,0)');
  g.fillStyle = wash; g.fillRect(0, 0, W, H);
  const flare = g.createRadialGradient(sx, sy, 0, sx, sy, 34 + pulse*5);
  flare.addColorStop(0, 'rgba(255,214,130,.75)'); flare.addColorStop(.3, 'rgba(255,160,70,.3)'); flare.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = flare; g.fillRect(sx-44, sy-44, 88, 88);
  const hx = CX + L[0]*R*.06, hy = CY - L[1]*R*.06;   // 빛 받는 쪽(왼쪽 위)이 더 밝다
  const halo = g.createRadialGradient(hx, hy, R*.9, hx, hy, R*1.34);
  halo.addColorStop(0, cssRgb(atmo, 0)); halo.addColorStop(.2, cssRgb(atmo, .5)); halo.addColorStop(.45, cssRgb(atmo, .16)); halo.addColorStop(1, cssRgb(atmo, 0));
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  // 해: 작은 픽셀 원 + 길어졌다 짧아지는 십자 빛살
  const ray = 9 + Math.round(pulse*3);
  g.fillStyle = '#ffd98a'; g.fillRect(sx-ray, sy, ray*2+1, 1); g.fillRect(sx, sy-ray, 1, ray*2+1);
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
    const d = Math.hypot(x, y); if (d > 5.3) continue;
    g.fillStyle = d > 4.3 ? '#f59a1c' : d > 2.8 ? '#ffcd45' : '#fff3c4'; g.fillRect(sx+x, sy+y, 1, 1);
  }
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
  const px=cellPx(),s=px>=42?2:1,cell=nodeCell(n),color=colorForCell(cell);
  const sprite=n.awakened?awakeAlien(color):aliens().sleep[0];   // 자리·머리 높이는 기본 장면으로 잰다 (숨쉴 때 이름표가 떨리지 않게)
  const sx = (p.x - CX) / view.R, sy = (p.y - CY) / view.R;
  const ax = sx, ay = sy * 0.8 - p.z * 0.6, m = Math.hypot(ax, ay);
  const ux = m < 1e-3 ? 0 : ax / m, uy = m < 1e-3 ? -1 : ay / m;
  const off = -px * 0.25;              // foot of the building sits inside its tile
  // head: 발에서 보이는 머리 꼭대기까지 (그림 위 빈 줄은 뺀다)
  return { s, ux, uy, sprite, color, h: sprite.height * s, head: (sprite.height - emptyTop(sprite)) * s, bx: p.x + ux * off, by: p.y + uy * off };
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
// 발밑 그림자: 픽셀 세 줄짜리 납작한 타원 (그림과 같은 방향으로 돌려 그린다)
function shadow(w, s) {
  fctx.fillStyle = 'rgba(6,8,18,.42)';
  fctx.fillRect(-w/2 + s, -s, w - 2*s, s); fctx.fillRect(-w/2, 0, w, s); fctx.fillRect(-w/2 + s, s, w - 2*s, s);
}
// 부드러운 빛 웅덩이: 깨어난 외계인은 루트 색으로, 우주인은 흰빛으로 둘레를 밝힌다
function lightPool(x, y, radius, color, alpha) {
  const glow = fctx.createRadialGradient(x, y, 0, x, y, radius), n = parseInt(color.slice(1), 16), c = [n>>16&255, n>>8&255, n&255];
  glow.addColorStop(0, cssRgb(c, alpha)); glow.addColorStop(.45, cssRgb(c, alpha*.35)); glow.addColorStop(1, cssRgb(c, 0));
  fctx.save(); fctx.globalCompositeOperation = 'lighter'; fctx.fillStyle = glow;
  fctx.fillRect(x - radius, y - radius, radius*2, radius*2); fctx.restore();
}
// 입자: 발먼지 · 반짝이 · 잠든 외계인의 z. 자리·속도는 낮은 해상도 픽셀(초당)
const particles = [];
function spawn(kind, x, y, vx, vy, life, color) { if (particles.length < 260) particles.push({kind, x, y, vx, vy, life, color, born: performance.now()}); }
function drawParticles(now) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i], age = (now - p.born) / p.life;
    if (age >= 1 || age < 0) { particles.splice(i, 1); continue; }
    const t = (now - p.born) / 1000, x = Math.round(p.x + p.vx*t), y = Math.round(p.y + p.vy*t);
    fctx.globalAlpha = age < .55 ? 1 : age < .8 ? .6 : .3; fctx.fillStyle = p.color;
    if (p.kind === 'spark') { fctx.fillRect(x, y, 1, 1); if (age > .2 && age < .6) { fctx.fillRect(x-1, y, 3, 1); fctx.fillRect(x, y-1, 1, 3); } }
    else if (p.kind === 'z') { fctx.fillRect(x, y, 3, 1); fctx.fillRect(x+1, y+1, 1, 1); fctx.fillRect(x, y+2, 3, 1); }
    else fctx.fillRect(x, y, age < .4 ? 2 : 1, age < .4 ? 2 : 1);
  }
  fctx.globalAlpha = 1;
}
const lighten = (hex, k) => { const n = parseInt(hex.slice(1), 16); return cssRgb(mixRgb([n>>16&255, n>>8&255, n&255], [255,255,255], k)); };
function drawAliens(now, tick) {
  const list = [];
  for (const n of state.nodes) {
    const p = project(vec(n.lat, n.lon));
    if (p && p.x > -60 && p.y > -60 && p.x < W + 60 && p.y < H + 60) list.push([p, n]);
  }
  list.sort((a, b) => a[0].z - b[0].z);   // limb first, so the ones facing the camera overlap them
  const px = cellPx();
  for (const [p, n] of list) if (n.awakened) { const f = pose(p, n); lightPool(f.bx, f.by, px*1.7, f.color, .3); }
  for (const [p, n] of list) {
    const { s, ux, uy, sprite, color, head, bx, by } = pose(p, n), frame = alienFrame(n, color, now);
    const jumping=state.alienJumpAt&&now-state.alienJumpAt<760?Math.abs(Math.sin((now-state.alienJumpAt)/760*Math.PI))*px*.33:0;
    fctx.save(); fctx.translate(bx, by); fctx.rotate(Math.atan2(ux, -uy)); shadow(Math.round(sprite.width*.6)*s, s); fctx.restore();
    place(frame,bx,by-jumping,ux,uy,s,frame.width/2);
    if (!tick) continue;
    const hx = bx + ux*head, hy = by + uy*head, beat = (now + beatOf(n)) % 2600;
    if (n.awakened) { if (Math.random() < .035) spawn('spark', hx + (Math.random()-.5)*sprite.width*s, hy + Math.random()*head*.6, (Math.random()-.5)*4, -5 - Math.random()*5, 800, lighten(color, .45)); }
    else if (beat < 45) spawn('z', hx + 5*s, hy + 2*s, 3, -6, 1500, '#a9c2d6');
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
  const cell=nodeCell(node),sprite=node.awakened?awakeAlien(colorForCell(cell)):aliens().sleep[0];
  target.save();target.imageSmoothingEnabled=false;target.drawImage(sprite,x-width/2,y,width,height);target.restore();
}
let lastDust = 0;
function drawSprite(now, tick) {
  const rank=rankOf(currentRankScore()).index,s=cellPx()>=42?2:1,feet=cellPx()*0.25;
  advanceTrail(trail,state.walker,state.facing);
  const p=project(state.walker),followers=[];
  followerSpots(trail,state.walker,followerCount(rank)).forEach(v=>{const q=project(v);if(q)followers.push(q);});
  const stand=(img,q,hop=0)=>{
    fctx.save();
    fctx.translate(Math.round(q.x),Math.round(q.y+feet));
    shadow(Math.round(img.width*.6)*s,s);
    fctx.scale(state.facing,1);
    fctx.drawImage(img,-img.width*s/2,-img.height*s-hop,img.width*s,img.height*s);
    fctx.restore();
  };
  const walking=isWalking(now),[kind,frame]=walkFrame(now);
  if(p)lightPool(p.x,p.y+feet,cellPx()*2.4,'#cfe6ff',.26);   // 우주인 둘레의 땅이 밝아진다
  // 화면에서 위쪽(먼 쪽)에 선 쪽을 먼저 그려 아래쪽이 위에 겹친다
  // 따라다니는 외계인은 차례로 통통 튄다 (걸을 때는 빠르게, 서 있을 때는 느리게)
  const small=(q,i)=>{const beat=Math.floor(now/(walking?110:420)+i*1.3)%4;stand(smallAlien(beat===3?1:0),q,walking&&beat===1?s:0);};
  followers.forEach((q,i)=>{if(!p||q.y<p.y)small(q,i);});
  if(p)stand(astronautFor(helmetColor(rank),kind,frame,rank===RANKS.length-1),p);
  followers.forEach((q,i)=>{if(p&&q.y>=p.y)small(q,i);});
  // 걸을 때 발밑에서 먼지가 뒤로 날린다
  if(tick&&p&&walking&&now-lastDust>80) {
    lastDust=now;
    for(let i=0;i<2;i++)spawn('dust',p.x-state.facing*(3+Math.random()*3)*s,p.y+feet-1-Math.random()*2,-state.facing*(8+Math.random()*10),-4-Math.random()*8,360+Math.random()*160,i?'#8fa0b8':'#c9d4e4');
  }
}
// 배경 박자: 지구본은 그대로 두고 우주 배경과 캐릭터 층만 초당 약 25번 다시 그린다 (숨쉬기·반짝임·입자).
// 움직임 줄이기 설정이면 돌리지 않는다. 행성계 홈·결과 화면에서는 쉰다
let lastAmbient = 0;
function ambient(now) {
  requestAnimationFrame(ambient);
  if (!W || !space || document.hidden || now - lastAmbient < 40 || document.body.classList.contains('at-home')) return;
  lastAmbient = now;
  if (document.body.classList.contains('results-open')) return;
  drawBackdrop(now); drawFx(now, true);
}
if (typeof requestAnimationFrame === 'function' && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(ambient);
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
