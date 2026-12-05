// 무전 창 + 스포트라이트. 튜토리얼·승진 통보·떠돌이 외계인 알림이 함께 쓴다.
const el=(tag,cls,html='')=>{const e=document.createElement(tag);if(cls)e.className=cls;e.innerHTML=html;return e;};
// 무전 창은 화면 아래에 뜬다. 밝힌 곳(구멍)을 가리면 상단 바 바로 아래로 옮긴다.
// 위로 옮겨도 가리면 아래에 그대로 둔다. hole = {top,bottom} (없으면 null)
export function radioPlacement(hole,{height,viewport,topBar=0,gap=20}) {
  if(!hole||!height)return 'bottom';
  const covers=(from,to)=>hole.top<to&&hole.bottom>from;
  const atBottom=covers(viewport-gap-height,viewport-gap),atTop=covers(topBar+8,topBar+8+height);
  return atBottom&&!atTop?'top':'bottom';
}

// 무전기 아이콘 9×17 픽셀: b UI 파랑(--ui), o UI 주황(--node) 화면(깜빡임). 비어 있는 칸(.)은 버튼·스피커 구멍
const RADIO_ICON=[
  '.b.......',
  '.b.......',
  '.b.......',
  '.b.......',
  '.b...bb..',
  'bbbbbbbbb',
  'bbbbbbbbb',
  'booooooob',
  'booooooob',
  'booooooob',
  'bbbbbbbbb',
  'bb.b.b.bb',
  'bbbbbbbbb',
  'bb.b.b.bb',
  'bbbbbbbbb',
  'bb.....bb',
  'bbbbbbbbb',
];
function radioIcon() {
  const groups={b:'',o:''},w=RADIO_ICON[0].length,h=RADIO_ICON.length;
  RADIO_ICON.forEach((row,y)=>{for(let x=0;x<row.length;){const c=row[x];let n=1;while(row[x+n]===c)n++;if(c!=='.')groups[c]+=`<rect x="${x}" y="${y}" width="${n}" height="1"/>`;x+=n;}});
  return `<svg class="d-icon" viewBox="0 0 ${w} ${h}" aria-hidden="true" shape-rendering="crispEdges">${Object.entries(groups).map(([c,r])=>`<g class="d-icon-${c}">${r}</g>`).join('')}</svg>`;
}

// parent: 무전 창을 붙일 곳. 행성계(홈)에서는 홈 화면 안에 붙여야 보인다 (.at-home은 홈 밖을 모두 숨긴다)
export function createRadio({parent=document.body}={}) {
  // spotlight: one hole with a huge shadow + 4 blockers so only the hole is clickable
  const shade=el('div','d-shade');shade.hidden=true;
  const hole=el('div','d-hole');shade.append(hole);
  const blockers=[0,1,2,3].map(()=>{const b=el('div','d-block');shade.append(b);return b;});

  const box=el('section','d-radio');box.hidden=true;
  box.setAttribute('role','dialog');box.setAttribute('aria-label','본부 무전');
  box.innerHTML=`${radioIcon()}<span class="d-label">[본부]</span><span class="d-step"></span>
    <p class="d-text" aria-live="polite"></p><span class="d-more" aria-hidden="true" hidden>▶</span>
    <button type="button" class="d-skip">튜토리얼 건너뛰기</button>`;
  parent.append(shade,box);
  const textEl=box.querySelector('.d-text'),stepEl=box.querySelector('.d-step');
  const moreEl=box.querySelector('.d-more'),skipEl=box.querySelector('.d-skip');

  let target=null,typing=null,waitClick=null,readTimer=0,closeTimer=0,session=0;   // session: open()마다 바뀐다. 앞 알림은 남은 문장을 멈춘다

  box.addEventListener('click',event=>{
    if(event.target===skipEl)return;
    if(box.classList.contains('d-notice'))return;
    if(typing){typing();return;}          // 타이핑 중 클릭 → 전부 표시
    if(waitClick)release();                // 읽는 시간 중 클릭 → 바로 다음 (▶ 표시)
  });

  function open({step='',skip=null}={}) {
    session++;clearTimeout(closeTimer);box.hidden=false;box.classList.remove('d-notice');stepEl.textContent=step;
    skipEl.hidden=!skip;skipEl.onclick=skip;
  }
  function close() {
    clearTimeout(closeTimer);box.hidden=true;spot(false);
    typing?.();clearTimeout(readTimer);waitClick=null;moreEl.hidden=true;textEl.textContent='';
  }
  function release() { clearTimeout(readTimer);moreEl.hidden=true;const done=waitClick;waitClick=null;done?.(); }
  // 다 읽을 시간만큼 기다렸다가 넘어간다 (피드백 12/05-22: 다음 버튼 클릭 없앰). 글자 수에 따라 약 2~4초
  // 기다리는 동안 ▶가 깜빡인다: 창을 누르면 바로 넘어간다
  function waitRead(text,resolve) { waitClick=resolve;moreEl.hidden=false;readTimer=setTimeout(release,readTime(text)); }
  const setStep=step=>{stepEl.textContent=step;};

  // types one line. click:true → 다 친 뒤 읽을 시간이 지나면 끝난다(클릭하면 더 빨리). click:false → 다 치면 바로 끝난다
  function line(text,{click=true,speed=48}={}) {
    clearTimeout(closeTimer);typing?.();clearTimeout(readTimer);waitClick=null;moreEl.hidden=true;
    return new Promise(resolve=>{
      let i=0,timer=0;
      const finish=()=>{
        clearInterval(timer);typing=null;textEl.textContent=text;
        if(click)waitRead(text,resolve);else resolve();
      };
      typing=finish;textEl.textContent='';
      timer=setInterval(()=>{i++;textEl.textContent=text.slice(0,i);if(i>=text.length)finish();},speed);
    });
  }
  // 지금 떠 있는 문장을 그대로 두고 읽을 시간만큼 기다린다 (타이핑 중이면 먼저 다 보여준다)
  function hold() {
    typing?.();
    return new Promise(resolve=>waitRead(textEl.textContent,resolve));
  }
  // short message that closes by itself (승진)
  // 알림이 떠 있는 동안 새 알림이 오면 새 알림이 이어받는다 (앞 알림의 남은 문장·닫기 타이머는 멈춤)
  async function notice(lines,ms=2600) {
    if(isBusy())return false;
    open();box.classList.add('d-notice');const mine=session;
    for(const text of lines){await line(text,{click:false});if(mine!==session)return false;}
    closeTimer=setTimeout(()=>{box.classList.remove('d-notice');close();},ms);
    return true;
  }
  const isBusy=()=>!box.hidden&&!box.classList.contains('d-notice');
  const isOpen=()=>!box.hidden;

  // target: false(off) | null(dim all) | 'clear'(block all, no dim) | selector | Element | ()=>DOMRect|null
  function spot(next) {
    target=next;shade.hidden=next===false;
    shade.classList.toggle('clear',next==='clear');tick();
  }
  function rectOf() {
    if(target===null||target==='clear')return null;
    if(typeof target==='function')return target();
    const node=typeof target==='string'?document.querySelector(target):target;
    if(!node||node.hidden||getComputedStyle(node).visibility==='hidden')return null;
    const r=node.getBoundingClientRect();
    return r.width&&r.height?r:null;
  }
  function place(where,topBar=0) {
    box.style.top=where==='top'?topBar+8+'px':'';box.style.bottom=where==='top'?'auto':'';
  }
  function tick() {
    if(shade.hidden){if(box.style.top)place('bottom');return;}
    const r=rectOf(),pad=8,W=innerWidth,H=innerHeight;
    const [x,y,w,h]=r?[Math.max(0,r.left-pad),Math.max(0,r.top-pad),r.width+pad*2,r.height+pad*2]:[W/2,H/2,0,0];
    Object.assign(hole.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    hole.classList.toggle('on',Boolean(r));
    // 좁은 화면에서 아래 판(정보창) 속 가족 칸을 무전 창이 가리지 않게
    const topBar=document.getElementById('top')?.offsetHeight??0;
    place(radioPlacement(r?{top:y,bottom:y+h}:null,{height:box.offsetHeight,viewport:H,topBar}),topBar);
    const boxes=[[0,0,W,y],[0,y+h,W,H-y-h],[0,y,x,h],[x+w,y,W-x-w,h]];
    blockers.forEach((b,i)=>{const [l,t,bw,bh]=boxes[i];
      Object.assign(b.style,{left:l+'px',top:t+'px',width:Math.max(0,bw)+'px',height:Math.max(0,bh)+'px'});});
  }
  return {open,close,line,hold,notice,spot,tick,setStep,isBusy,isOpen};
}

// 한 줄을 다 읽는 데 주는 시간(ms): 짧은 줄 2초, 긴 줄 최대 4초
export function readTime(text) { return Math.round(Math.min(4000,Math.max(2000,1000+String(text).length*40))); }

// 글꼴(Galmuri)이 다 받아진 뒤에 무전 창을 띄운다. 받기 전에 띄우면 글자 폭이 바뀌면서 창 높이·위치가 흔들린다 (피드백 11/30-1)
export function fontsReady(timeout=2500) {
  const ready=globalThis.document?.fonts?.ready;
  if(!ready)return Promise.resolve();
  return Promise.race([ready.then(()=>{},()=>{}),new Promise(r=>setTimeout(r,timeout))]);
}
