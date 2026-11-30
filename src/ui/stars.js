// 배경 별: 행성계 홈과 탐험 결과가 같은 별밭을 쓴다. 매번 같은 자리에 (화면 크기만 따라간다), 3배 픽셀.
// 별 중 일부는 반짝인다: 각자 박자에 맞춰 밝기가 계단식으로 바뀐다(밝게 ↔ 흐리게 ↔ 꺼짐).
const COLORS=['#6fdcff','#f3e2b8','#3f5560'];   // UI 파랑 · 크림 · 흐린 남색 (홈 화면과 같은 비율로 뽑는다)
const TICK=420;                                  // 반짝임 한 칸(ms)

export function makeStars(w,h) {
  let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const stars=[];
  for(let i=0;i<w*h/150;i++) {   // 별 수: 픽셀 150칸에 하나 (처음 90칸에 하나보다 약 40% 적게)
    const color=rand()<.15?COLORS[0]:rand()<.5?COLORS[1]:COLORS[2];
    const x=Math.floor(rand()*w),y=Math.floor(rand()*h);
    // 흐린 별을 뺀 별의 약 3분의 1이 반짝인다. period: 몇 칸마다 한 번, phase: 언제 시작하는지
    const twinkle=color!==COLORS[2]&&(i%3===0);
    stars.push({x,y,color,twinkle,period:4+(i*7)%6,phase:(i*13)%10});
  }
  return stars;
}

// 멈춘 그림(탐험 카드 등)에 같은 별밭을 그린다. scale = 별 한 칸의 크기(px). 반짝이는 별도 켜진 채로
export function paintStars(g,width,height,scale=3) {
  for(const s of makeStars(Math.ceil(width/scale),Math.ceil(height/scale))){g.fillStyle=s.color;g.fillRect(s.x*scale,s.y*scale,scale,scale);}
}

// canvas에 별밭을 그리고 반짝이게 한다. 화면에 보이지 않는 동안(display:none 등)은 쉰다.
export function createStarfield(canvas) {
  let stars=[],timer=0;
  function resize() {
    const w=Math.ceil(innerWidth/3),h=Math.ceil(innerHeight/3);
    canvas.width=w;canvas.height=h;stars=makeStars(w,h);draw(0);
  }
  function draw(step) {
    const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height);
    for(const s of stars) {
      let alpha=1;
      if(s.twinkle){const k=(step+s.phase)%s.period;alpha=k===0?0:k===1?.35:1;}
      if(!alpha)continue;
      g.globalAlpha=alpha;g.fillStyle=s.color;g.fillRect(s.x,s.y,1,1);
    }
    g.globalAlpha=1;
  }
  function stop() { clearInterval(timer);removeEventListener('resize',resize); }
  function tick() {
    if(!canvas.isConnected){stop();return;}                    // 화면에서 빠진 별밭은 멈춘다
    if(getComputedStyle(canvas).display==='none')return;       // 숨겨진 동안은 그리지 않는다
    draw(Math.floor(performance.now()/TICK));
  }
  resize();addEventListener('resize',resize);
  timer=setInterval(tick,TICK);
  return {resize,stop};
}
