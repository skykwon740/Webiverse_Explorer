import {state,ENTERED,requestRedraw,visitCurrent,awakenCurrentNode} from '../core/state.js';
import {vec, nodeCell,cellVec} from '../core/grid.js';
import {cellPx, project, pose, PX, marksOf, MARKS, MARK_PIXEL, MARKS_LIFT} from '../world/renderer.js';
import {esc, showChain, setStoryOpen} from './panel.js';
import {createStory} from './story.js';
import {createViewer} from './viewer.js';
import {flushMemo} from './memo.js';
const labelsEl=document.getElementById('labels');
let lastLabels='';
const resultEl=document.getElementById('resultActions'),viewerEl=document.getElementById('viewer'),familyEl=document.getElementById('familyPanel');
const imageButton=document.getElementById('openImages');
const titleEl=document.getElementById('resultTitle'),closeStoryEl=document.getElementById('closeStory');
let story,autoKey=null;
// 정보창을 위쪽(제목 줄)을 잡고 끌어 옮긴 자리 (12/05 사용자 요청). 옮기면 그 화면 자리에 머물고, 가족·이미지 창이 따라온다.
// 정보창을 닫거나 다시 열면 원래대로 캐릭터 옆에서 시작한다
let pinned=null;
const keyOf=n=>n.lang+':'+n.t;
const nodeHere=()=>state.nodes.find(m=>nodeCell(m)===state.here);
// 새 여정이 시작되면 정보창을 닫는다. 서 있던 외계인 앞에서 저절로 다시 열리지는 않는다
export function hideResults(){pinned=null;story?.close();resultEl.hidden=true;const n=nodeHere();autoKey=n?keyOf(n):null;}
// 외계인 칸에 도착하면 정보창이 저절로 열린다. 닫은 뒤에는 서 있는 외계인을 클릭하면 다시 열린다
export function createResults({onChoose,onFirstContact,planFamily,onPreview}) {
  const viewer=createViewer({onChange(kind){
    imageButton.setAttribute('aria-expanded',String(kind==='images'));
    requestRedraw();
  }});
  story=createStory({
    onChoose,planFamily,onPreview,onFirstContact(n){showChain();onFirstContact?.(n);},
    onToggle(open){
      pinned=null;
      if(open){awakenCurrentNode();viewer.prefetch(story.node);}
      else{viewer.close();flushMemo();}
      resultEl.hidden=!open;resultEl.classList.toggle('open',open);
      setStoryOpen(open);requestRedraw();
      // 창 자체로 초점을 옮긴다. 버튼으로 옮기면 창을 연 Enter가 그 버튼까지 눌러 버린다
      if(open)document.getElementById('story').focus();
    },
  });
  function arrive() {
    const n=nodeHere(),key=n?keyOf(n):null;
    if(story.node&&key!==keyOf(story.node))story.close();
    // 걷는 도중 지나는 칸이나 여정이 진행 중일 때는 열지 않는다
    if(key!==autoKey) {
      if(n&&state.walkPath.length===0&&!state.busy){autoKey=key;story.open(n);}
      else autoKey=null;
    }
    requestRedraw();
    if(n) {
      titleEl.textContent=n.t;
      imageButton.setAttribute('aria-label',n.t+' 이미지 더보기');
    }
    showChain();
  }
  function openStory(){const n=nodeHere();if(n&&!state.busy)story.open(n);}
  function enter(){
    if(visitCurrent())showChain();
  }
  imageButton.addEventListener('click',()=>{
    const n=nodeHere();if(!n||!story.node)return;
    enter();viewer.toggle(n,imageButton);
  });
  closeStoryEl.addEventListener('click',()=>story.close());
  // 제목 줄을 잡고 끌면 정보창이 옮겨지고, 양옆 창(가족·이미지)이 함께 따라온다. 버튼(하트·X)은 그대로 눌린다
  const head=resultEl.querySelector?.('.result-head');
  let drag=null;
  head?.addEventListener('pointerdown',event=>{
    if(event.button!==0||event.target.closest('button')||!resultEl.classList.contains('open')||innerWidth<=600)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:parseFloat(resultEl.style.left)||0,top:parseFloat(resultEl.style.top)||0};
    try{head.setPointerCapture?.(event.pointerId);}catch{}resultEl.classList.add('dragging');event.preventDefault();
  });
  head?.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    pinned={left:drag.left+event.clientX-drag.x,top:drag.top+event.clientY-drag.y};
    placePinned();
  });
  const drop=event=>{if(!drag||event.pointerId!==drag.id)return;drag=null;resultEl.classList.remove('dragging');try{head.releasePointerCapture?.(event.pointerId);}catch{}};
  head?.addEventListener('pointerup',drop);head?.addEventListener('pointercancel',drop);
  addEventListener('keydown',event=>{if(event.key==='Escape'&&story.node)story.close();});
  // 요약·후보가 들어오거나 작은 화면을 접고 펴서 크기가 바뀌면 바로 자리를 다시 잡는다
  const resized=new ResizeObserver(requestRedraw);resized.observe(resultEl);resized.observe(familyEl);
  // 지금 서 있는 외계인을 클릭했는지
  const isAlienHere=cell=>cell===state.here&&Boolean(nodeHere());
  return {arrive,openStory,isAlienHere};
}
// 관심(하트)·메모(말풍선) 그림. 머리와 이름표 사이에 나란히 (그림 한 칸 = 화면 2px)
function marksHtml(n) {
  const list = marksOf(n);
  if (!list.length) return '';
  const alt = {heart:'관심', memo:'메모'};
  return list.map(m => `<img class="mark-${m}" src="${MARKS[m].src}" alt="${alt[m]}" width="${MARKS[m].w*MARK_PIXEL}" height="${MARKS[m].h*MARK_PIXEL}">`).join('');
}
function drawLabels() {
  const showOld = cellPx() >= 9;
  let html = '';
  resultEl.style.visibility = familyEl.style.visibility = 'hidden';   // shown again below if its building is in view
  state.nodes.forEach((n, idx) => {
    const inTrip = state.trip.includes(idx), marks = marksHtml(n);
    const labelled = inTrip || showOld || nodeCell(n) === state.here;
    if (!labelled && !marks) return;
    const p = project(vec(n.lat, n.lon)); if (!p) return;
    const entered = state.cells[nodeCell(n)] === ENTERED;
    const cls = !inTrip ? 'lb old' : entered ? 'lb in' : 'lb';
    const f = pose(p, n), reach = f.head + 1;   // 보이는 머리 바로 위 (화면 3px 띄움)
    const lx = f.bx + f.ux * reach, ly = f.by + f.uy * reach;
    if (nodeCell(n) === state.here && !resultEl.hidden) {   // the open window takes the label's place
      placeOpen(lx * PX, ly * PX, (p.y + cellPx() * 0.25) * PX + 8, p.x * PX, f.h * PX);
      // 정보창이 열려 있어도 하트·메모 표시는 머리 위에 보인다 (누르거나 쓰면 바로 보이게)
      if (marks) html += `<span class="lb-marks solo" style="left:${lx*PX}px;top:${ly*PX}px">${marks}</span>`;
      return;
    }
    // 외계인 머리 → 하트·메모 말풍선(나란히) → 단어 이름표. 이름표를 안 보이는 거리에서는 표시만 머리 위에
    if (labelled) html += `<span class="${cls}" style="left:${lx*PX}px;top:${ly*PX - (marks ? MARKS_LIFT : 0)}px">${marks ? `<span class="lb-marks">${marks}</span>` : ''}${esc(n.t)}</span>`;
    else html += `<span class="lb-marks solo" style="left:${lx*PX}px;top:${ly*PX}px">${marks}</span>`;
  });
  const destination=state.walkPath.at(-1);
  if(destination!==undefined) {
    const p=project(cellVec(destination));
    if(p)html+=`<span class="lb destination" style="left:${p.x*PX}px;top:${p.y*PX}px">◎ 목적지</span>`;
  }
  if(lastLabels!==html){labelsEl.innerHTML=html;lastLabels=html;}
}
// the info window floats over the building, kept inside the area the panels leave free.
// An open window goes above the label, else below the character, else beside the alien so it stays in sight.
function placeOpen(x, y, below, charX = x, charH = 0) {
  const w = resultEl.offsetWidth, h = resultEl.offsetHeight, side = document.getElementById('side').offsetWidth;
  const top = document.getElementById('top').offsetHeight;
  resultEl.style.visibility = 'visible';
  if (resultEl.classList.contains('open') && innerWidth <= 600) {   // 좁은 화면: 정보창은 위, 가족 고르기는 아래에 붙는 판
    resultEl.style.left = resultEl.style.top = familyEl.style.left = familyEl.style.top = '';
    familyEl.style.visibility = 'visible'; placeViewer(); return;
  }
  // 접힌 정보창(이름표 자리)은 패널 왼쪽 빈 곳 안에
  const right = innerWidth - side, clampX = v => Math.max(w/2 + 8, Math.min(right - w/2 - 8, v));
  if (!resultEl.classList.contains('open')) {
    resultEl.style.left = clampX(x) + 'px';
    resultEl.style.top = Math.max(top + h + 8, Math.min(innerHeight - 8, y)) + 'px'; return;
  }
  if (pinned) { placePinned(); return; }
  const minY = top + 8, maxY = innerHeight - 8, gap = 40;
  // 펼친 정보창은 늘 캐릭터 바로 오른쪽, 캐릭터 높이 가운데 (사용자 요청 12/05: 캐릭터를 가리지 않게, 자리를 바꾸지 않게).
  // 위아래만 화면 안으로 맞추고, 옆으로는 옮기지 않는다 (오른쪽이 좁으면 패널 위로 겹쳐도 그 자리)
  const reach = Math.max(gap, charH / 2 + 16), mid = (y + below) / 2;
  resultEl.style.left = charX + reach + w / 2 + 'px';
  // 포인터가 창 위에 있으면 높이가 바뀌어도 위아래 자리를 다시 고르지 않는다 (가족 설명·↻로 높이가 바뀔 때 떨림 방지). 넘칠 때만 위로
  if (resultEl.matches?.(':hover') && resultEl.style.top) resultEl.style.top = Math.max(minY, Math.min(parseFloat(resultEl.style.top), maxY - h)) + 'px';
  else resultEl.style.top = Math.max(minY, Math.min(maxY - h, mid - h / 2)) + 'px';
  placeBeside();
}
// 끌어 옮긴 정보창: 그 화면 자리에 두되 화면 밖으로는 나가지 않게
function placePinned() {
  const w = resultEl.offsetWidth, h = resultEl.offsetHeight, minY = document.getElementById('top').offsetHeight + 8;
  pinned.left = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, pinned.left));
  pinned.top = Math.max(minY, Math.min(innerHeight - 8 - h, pinned.top));
  resultEl.style.visibility = 'visible';
  resultEl.style.left = pinned.left + 'px'; resultEl.style.top = pinned.top + 'px';
  placeBeside();
}
// 정보창 양옆 창 (12/05 사용자 요청): 가족 고르기 창은 정보창 바로 오른쪽(기본으로 열림),
// 이미지 창(이미지 더보기)은 정보창 바로 왼쪽. 둘 다 같은 간격(8px)을 두고 윗선을 정보창에 맞춘다.
// 자리가 있든 없든 그 자리 (화면 밖으로 넘치면 위아래만 화면 안으로)
const SIDE_GAP = 8;
function placeBeside() {
  // 펼친 정보창은 style.left가 가운데(translate -50%), style.top이 윗선이다
  const half = resultEl.offsetWidth / 2, infoLeft = parseFloat(resultEl.style.left) - half, infoRight = parseFloat(resultEl.style.left) + half;
  const infoTop = parseFloat(resultEl.style.top), minY = document.getElementById('top').offsetHeight + 8;
  const topFor = el => Math.max(minY, Math.min(innerHeight - el.offsetHeight - 8, infoTop)) + 'px';
  if (!familyEl.hidden) {
    familyEl.style.visibility = 'visible';
    familyEl.style.left = infoRight + SIDE_GAP + 'px';
    familyEl.style.top = topFor(familyEl);
  }
  placeViewer(infoLeft, topFor);
}
// 이미지 창: 정보창 바로 왼쪽. 좁은 화면(위쪽에 겹쳐 뜨는 판)이거나 닫혀 있으면 CSS 기본 자리로 둔다
function placeViewer(infoLeft, topFor) {
  const free = !viewerEl.hidden && innerWidth > 600 && resultEl.classList.contains('open') && !resultEl.hidden && topFor;
  if (!free) { viewerEl.style.left = viewerEl.style.top = viewerEl.style.right = ''; return; }
  viewerEl.style.right = 'auto';
  viewerEl.style.left = infoLeft - SIDE_GAP - viewerEl.offsetWidth + 'px';
  viewerEl.style.top = topFor(viewerEl);
}

export {drawLabels};
