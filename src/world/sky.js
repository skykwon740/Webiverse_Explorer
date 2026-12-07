// 탐색 화면 행성 뒤의 우주 배경 (2026-12-07, 행성계와 같은 픽셀 성운·별 세 겹·별똥별).
// 지구본 캔버스(#c)보다 앞에 넣어 행성 뒤에 깔린다. 지구본을 돌리면 별이 겹마다 다르게 밀려 멀고 가까운 느낌이 난다.
// 결과 화면에서는 숨긴다 (결과 화면은 예전 바탕 그대로). 움직임 줄이기 설정이면 한 번만 그린다
import {createSpace} from './art.js';
import {camera as view} from './camera.js';

const PX=3;   // 지구본과 같은 픽셀 크기 (그림 한 칸 = 화면 3px)

export function createExploreSky({seed=1}={}) {
  const canvas=document.createElement('canvas');
  canvas.className='explore-sky';canvas.setAttribute('aria-hidden','true');
  document.body.prepend(canvas);
  const sky=createSpace(canvas,{seed,hue:215});
  const shift=()=>[(view.lon||0)*1.8,-(view.lat||0)*1.8];
  const size=()=>{sky.resize(Math.ceil(innerWidth/PX),Math.ceil(innerHeight/PX));sky.draw(performance.now(),...shift());};
  size();addEventListener('resize',size);
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(still)return canvas;
  let last=0;
  const frame=now=>{
    requestAnimationFrame(frame);
    if(now-last<40||document.body.classList.contains('results-open'))return;
    last=now;sky.draw(now,...shift());
  };
  requestAnimationFrame(frame);
  return canvas;
}
