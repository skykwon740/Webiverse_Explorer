// 고화질 픽셀 시안(2026-12-07): 캐릭터 그림을 코드로 찍는다. 글자 한 칸 = 픽셀 한 칸, '.' = 빈 칸.
// 몸을 부위로 나눠 장면마다 조금씩 옮겨 붙이고, 마지막에 바깥선을 자동으로 두른다 → 걷기 8장 · 숨쉬기 4장.
// 색 약속은 예전 그림과 같다: 헬멧 유리 = 어두운 무채색(계급 색으로 물듦), 외계인 몸 = 초록 계열(행성마다 색상 회전),
// 깨어난 외계인의 분홍 = 루트 색으로 물듦.

const grid=(w,h)=>Array.from({length:h},()=>Array(w).fill('.'));
function stamp(g,rows,x,y) {
  rows.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch!=='.'&&g[y+j]&&x+i>=0&&x+i<g[0].length)g[y+j][x+i]=ch;}));
}
const dot=(g,x,y,ch)=>{if(g[y]&&x>=0&&x<g[0].length)g[y][x]=ch;};
function outlined(g,ch) {
  const out=g.map(row=>row.slice());
  g.forEach((row,y)=>row.forEach((c,x)=>{
    if(c==='.'&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{const n=g[y+dy]?.[x+dx];return n&&n!=='.';}))out[y][x]=ch;
  }));
  return out;
}
function toCanvas(g,colors) {
  const c=document.createElement('canvas');c.width=g[0].length;c.height=g.length;
  const ctx=c.getContext('2d');
  g.forEach((row,y)=>row.forEach((ch,x)=>{if(ch!=='.'){ctx.fillStyle=colors[ch];ctx.fillRect(x,y,1,1);}}));
  return c;
}

// ── 우주인 22×24 (오른쪽을 본다) ──
const SUIT={W:'#f4f6fb',w:'#cfd6e6',g:'#8f9bbd',G:'#5d6990',o:'#171a2c',v:'#2a2a2a',V:'#373737',k:'#202020',x:'#ffffff',
  r:'#f08a4b',R:'#a8552c',b:'#6fdcff',B:'#2f6f8a',y:'#8592b6',Y:'#4a5578',C:'#ffe066',c:'#f0a83c'};
const HELMET=[
  '...WWWWWWWW...',
  '.WWWWWWWWWWWW.',
  'WWWWWWWWWWWWWW',
  'WWWWWkkkkkkkWW',
  'wWWWkvvxxvvvkW',
  'wWWkvvxvvvvvVk',
  'wWWkvvvvvvvvVk',
  'wWWkvvvvvvvVVk',
  'gwWWkvvvvvVVkW',
  'gwWWWkkkkkkkWW',
  '.ggwWWWWWWWwg.',
  '...ggwwwwgg...',
];
const TORSO=['GGoWWWWWWw.','GroWWWWWbwg','GgoWWWWWWwg','GGowWWWWwg.','...wwwwwg..'];
const ARM=['gWw','gWw','.rR'];
const CROWN=['C..CC..C','CCCCCCCC','cccccccc'];
function leg(g,hip,dx,lift,near) {
  const [a,b]=near?['W','w']:['w','g'],foot=hip+dx;
  dot(g,hip,20,a);dot(g,hip+1,20,b);
  const y=lift?21:22;
  if(!lift){const mid=hip+Math.round(dx/2);dot(g,mid,21,a);dot(g,mid+1,21,b);}
  dot(g,foot,y,near?'y':'Y');dot(g,foot+1,y,'Y');
  if(near)dot(g,foot+2,y,'Y');
}
// body·head: 몸통·헬멧이 내려앉는 칸 수, sway: 안테나 끝이 뒤로 젖는 칸 수, arm: 팔 흔들기, dim: 불빛 꺼진 장면
function astronaut({near=[0,0],far=[0,0],body=0,head=0,arm=0,sway=0,dim=false,crown=false}) {
  const g=grid(22,24);
  leg(g,9,far[0],far[1],false);leg(g,12,near[0],near[1],true);
  stamp(g,TORSO,5,15+body);
  if(dim)dot(g,6,16+body,'R');
  stamp(g,ARM,10+arm,16+body);
  stamp(g,HELMET,4,3+head);
  if(crown)stamp(g,CROWN,7,head);
  else{dot(g,6,2+head,'G');dot(g,6-sway,1+head,dim?'B':'b');}
  return toCanvas(outlined(g,'o'),SUIT);
}
const STEP=[[2,0],[1,0],[0,0],[-1,0],[-2,0],[-1,1],[0,1],[1,1]];   // 앞 다리: 내딛고 → 밀고 → 들어 앞으로
const BOB=[1,0,0,0,1,0,0,0],SWING=[-1,-1,0,1,1,1,0,-1];
export function astronautFrames(crown=false) {
  return {
    idle:[0,0,1,1].map((drop,i)=>astronaut({body:drop,head:drop,dim:i===3,crown})),
    // 헬멧은 몸통보다 한 장 늦게, 안테나 끝은 그보다 더 늦게 따라온다
    walk:STEP.map((near,i)=>astronaut({near,far:STEP[(i+4)%8],body:BOB[i],head:BOB[(i+7)%8],arm:SWING[i],sway:BOB[(i+7)%8]||BOB[(i+6)%8],crown})),
  };
}

// ── 외계인 24×30 ──
const SKIN={H:'#ecffb0',L:'#c5f27a',M:'#9fdc58',D:'#6db544',F:'#4c8f36',e:'#27401a',o:'#1f3314',x:'#ffffff',P:'#ffb3c6',p:'#ff86a6',c:'#fffbe8'};
const BODY=[
  '........MMMMMMMM........',
  '......LLLLLLLMMMMM......',
  '.....LLLLLLLLMMMMMM.....',
  '....LLHHLLLLMMMMMMMM....',
  '....LHHHLLLMMMMMMMMM....',
  '...LLHHLLLMMMMMMMMMMD...',
  '...LLLLLLMMMMMMMMMMMD...',
  '...LLLLMMMMMMMMMMMMMD...',
  '...LLMMMMMMMMMMMMMMDD...',
  '...LMMMMMMMMMMMMMMMDD...',
  '...MMMMMMMMMMMMMMMDDD...',
  '...MMMMMMMMMMMMMMDDDD...',
  '...DMMMMMMMMMMMMDDDDD...',
  '....DMMMMMMMMMDDDDDD....',
  '....DDDMMMMDDDDDDDDD....',
  '.....DDDDDDDDDDDDDD.....',
  '.....FFDDDDDDDDDDFF.....',
  '....FFFF........FFFF....',
  '....FFFF........FFFF....',
];
const FLOWER=['..pPPp..','.pPccPp.','pPPccPPp','.pPPPPp.','...DD...','...DD...','...DD...'];
function alien({awake=false,blink=false,shape=0}) {
  let g=grid(24,30);
  stamp(g,BODY,0,10);
  for(const [x,side] of [[5,1],[17,-1]]) {   // 더듬이: 둥근 끝 + 비스듬한 대
    stamp(g,['HL','LM'],x,5);
    dot(g,side>0?7:16,7,'D');dot(g,side>0?8:15,8,'D');dot(g,side>0?8:15,9,'D');
  }
  if(awake)stamp(g,FLOWER,8,3);
  const closed=!awake||blink;
  for(const x of [7,14]) {
    if(closed){dot(g,x,17,'e');dot(g,x+1,18,'e');dot(g,x+2,17,'e');}
    else{for(let y=16;y<19;y++){dot(g,x+(x>10?1:0),y,'e');dot(g,x+(x>10?2:1),y,'e');}dot(g,x+(x>10?1:0),16,'x');}
  }
  if(awake){dot(g,10,20,'e');dot(g,11,21,'e');dot(g,12,21,'e');dot(g,13,20,'e');for(const x of [5,6,17,18])dot(g,x,20,'p');}
  else{dot(g,11,20,'e');dot(g,12,20,'e');}
  // 숨쉬기: 몸 한 줄을 빼면 납작(발은 그대로), 한 줄을 겹치면 길쭉
  if(shape<0)g=[grid(24,1)[0],...g.slice(0,23),...g.slice(24)];
  if(shape>0)g=[...g.slice(1,23),g[22].slice(),...g.slice(23)];
  return toCanvas(outlined(g,'o'),SKIN);
}
export function alienFrames() {
  return {
    sleep:[0,1,0,-1].map(shape=>alien({shape})),
    awake:[-1,0,1].map(shape=>alien({awake:true,shape})),
    blink:[-1,0,1].map(shape=>alien({awake:true,blink:true,shape})),
  };
}

// ── 우주선 22×12 (오른쪽을 본다): 유리 덮개 안에 우주인 헬멧이 보인다. 행성계에서 마우스를 따라 난다 (시안 B안, 2026-12-07) ──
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
  const g=grid(22,12);stamp(g,SHIP,1,1);
  return toCanvas(outlined(g,'o'),SUIT);
}
