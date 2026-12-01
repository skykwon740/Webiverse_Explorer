// 계급이 오를 때의 축하: 위쪽 가운데 배너(계급 헬멧 + 새 계급) · 짧은 효과음 · 따라오는 작은 외계인의 말풍선.
// 예전엔 튜토리얼과 같은 무전 창에 문장만 떠서 승진했다는 걸 알아차리기 어려웠다 (피드백 11/30-7).
import {state} from '../core/state.js';
import {project,PX} from '../world/renderer.js';
import {drawBadge} from './ending.js';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 작은 외계인이 새 계급을 불러 준다. {rank} 자리에 계급 이름
export const CHEERS=['{rank}님! 이제부터 따라갈게요!','{rank}님이다! 우리도 데려가 줘요!','와! {rank}님 만세!'];
export const cheerLine=(rankName,i=0)=>CHEERS[i%CHEERS.length].replace('{rank}',rankName);

// 파일 없이 Web Audio로 만든 '빠바밤' 세 음. 소리는 사용자가 한 번이라도 누른 뒤에만 난다
let audio=null;
export function fanfare() {
  try {
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return false;
    audio??=new Context();if(audio.state==='suspended')audio.resume();
    const t=audio.currentTime;
    [[523.25,0],[659.25,.12],[783.99,.24],[1046.5,.36]].forEach(([freq,at],i)=>{
      const osc=audio.createOscillator(),gain=audio.createGain();
      osc.type='square';osc.frequency.value=freq;
      const start=t+at,len=i===3?.35:.11;
      gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.07,start+.01);gain.gain.exponentialRampToValueAtTime(.0001,start+len);
      osc.connect(gain).connect(audio.destination);osc.start(start);osc.stop(start+len+.02);
    });
    return true;
  } catch { return false; }
}

export function createPromotion() {
  const banner=document.createElement('section');banner.className='d-promo';banner.hidden=true;
  banner.setAttribute('role','status');banner.setAttribute('aria-live','assertive');
  banner.innerHTML=`<canvas width="64" height="80" aria-hidden="true"></canvas><div><small>승진!</small><strong></strong><p></p><em></em></div>`;
  const bubble=document.createElement('div');bubble.className='d-cheer';bubble.hidden=true;bubble.setAttribute('aria-hidden','true');
  document.body.append(banner,bubble);
  let bannerTimer=0,bubbleTimer=0,count=0;
  // rank: RANKS 항목, index: 계급 번호, extra: [다음 계급 안내, 행성 열림 안내]
  function celebrate(rank,index,extra=[]) {
    drawBadge(banner.querySelector('canvas'),index);
    banner.querySelector('strong').textContent=rank.name;
    banner.querySelector('p').textContent=rank.line||'';banner.querySelector('p').hidden=!rank.line;
    banner.querySelector('em').innerHTML=extra.filter(Boolean).map(esc).join('<br>');
    banner.hidden=false;banner.classList.remove('show');void banner.offsetWidth;banner.classList.add('show');
    clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>{banner.hidden=true;},extra.length>1?5200:4200);
    bubble.textContent=cheerLine(rank.name,count++);bubble.hidden=false;
    clearTimeout(bubbleTimer);bubbleTimer=setTimeout(()=>{bubble.hidden=true;},4200);
    fanfare();tick();
  }
  // 말풍선은 우주인 뒤를 따라오는 작은 외계인 머리 위에 붙는다
  function tick() {
    if(bubble.hidden||!state.walker)return;
    const p=project(state.walker);
    bubble.style.visibility=p?'visible':'hidden';
    if(p){bubble.style.left=p.x*PX+'px';bubble.style.top=p.y*PX+'px';}
  }
  return {celebrate,tick,isShowing:()=>!banner.hidden};
}
