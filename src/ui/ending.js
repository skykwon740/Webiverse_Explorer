// Final exploration view: route replay, planet return, and a downloadable planet card.
import {state,ROAD,routeColor} from '../core/state.js';
import {RANKS,rankOf} from '../core/ranks.js';
import {progress,currentRankScore} from '../core/progress.js';
import {currentPlanet} from '../core/planets.js';
import {getInterest} from '../core/interests.js';
import {vec} from '../core/grid.js';
import {drawGlobeSnapshot,drawAlienSnapshot,cv,unproject,resize,project,pose,PX} from '../world/renderer.js';
import {focusCamera} from '../world/camera.js';
import {createStarfield,paintStars} from './stars.js';

const HELMET=[
  '....k..k..k.....','....kk.kk.kk....','....kkkkkkkk....','....kkkkkkkk....',
  '................','.....dddddd.....','...ddwwwwwwdd...','..dwwwwwwwwwwd..',
  '.dwwvvvvvvvvwwd.','.dwvvvvvvvvvvwd.','dwwvvhvvvvvvvwwd','dwwvvvhvvvvvvwwd',
  'dwwvvvvvvvvvvwwd','.dwvvvvvvvvvvwd.','.dwwvvvvvvvvwwd.','..dwwwwwwwwwwd..',
  '...ddwwwwwwdd...','..dddddddddddd..','..dccccccccccd..','..dddddddddddd..',
];
export function drawBadge(canvas,index) {
  const rank=RANKS[index],top=index===RANKS.length-1,s=canvas.width/16,g=canvas.getContext('2d');
  const color={d:'#0b0b10',w:'#e8e4d8',h:'#ffffff',v:rank.visor,c:rank.collar,k:'#ffe066'};
  g.clearRect(0,0,canvas.width,canvas.height);
  HELMET.forEach((row,y)=>[...row].forEach((ch,x)=>{if(ch==='.'||(ch==='k'&&!top))return;g.fillStyle=color[ch];g.fillRect(x*s,y*s,s,s);}));
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function discovered() {let n=0;for(const c of state.cells)if(c>=ROAD)n++;return n/state.cells.length;}
function routeColorAt(root) {return state.journeys[root]?.color||routeColor(root);}

export function createEnding({onReplayTutorial,onHome}={}) {
  const tools=document.createElement('div');tools.className='d-tools';
  tools.innerHTML=`<button type="button" class="d-end">탐험 마치기</button><button type="button" class="d-replay" title="처음 해 본 튜토리얼(본부 무전 안내)을 다시 본다">튜토리얼 다시 보기</button>`;
  document.getElementById('side')?.append(tools);
  const view=document.createElement('main');view.className='f-results';view.hidden=true;
  view.setAttribute('aria-label','탐험 결과');
  view.innerHTML=`<header class="f-heading"><div><small>EXPLORATION COMPLETE</small><h1>탐험 결과</h1><p class="f-planet"></p><p class="f-instructions">행성을 돌려가며 탐험한 길을 볼 수 있다.<br>길을 클릭하면 탐험 경로를 확인할 수 있다.<br>원하는 장면을 탐험 카드로 저장할 수 있다.</p></div></header>
    <section class="f-route-panel" aria-live="polite"><h2>탐험 경로</h2><p class="f-route-empty">행성 위의 색칠된 길이나 외계인을 선택하면 탐험 경로가 표시된다.</p><div class="f-route-list"></div><button type="button" class="f-return-planet">행성 전체 보기</button></section>
    <aside class="f-stats" aria-label="탐험 통계"></aside>
    <footer class="f-actions"><button type="button" class="f-save">탐험 카드 저장</button><button type="button" class="f-resume">계속 탐험하기</button></footer>
    <p class="f-exit-hint" aria-hidden="true">지금까지의 모든 행성과 여정을 행성계에서 확인해 보세요! <b>↓</b></p>
    <button type="button" class="f-exit">행성계</button>
    <section class="f-save-modal" hidden role="dialog" aria-modal="true" aria-label="탐험 카드 저장"></section>`;
  document.body.append(view);
  // 배경 별: 행성계 홈과 같은 별밭을 지구본 뒤에 깐다 (결과 화면에서만 보인다. 지구본 바깥은 투명하게 그린다)
  const starCanvas=document.createElement('canvas');starCanvas.className='result-stars';starCanvas.setAttribute('aria-hidden','true');
  document.body.prepend(starCanvas);createStarfield(starCanvas);
  const endButton=tools.querySelector('.d-end'),list=view.querySelector('.f-route-list'),empty=view.querySelector('.f-route-empty');
  const noteTooltip=document.createElement('div');noteTooltip.className='f-note-tooltip';noteTooltip.textContent='메모 보기';noteTooltip.hidden=true;document.body.append(noteTooltip);
  let saveOpen=false,skipRepeatPromptOnce=false;
  const savedCards=new Set();
  let pointerStart=null,suppressClick=false;
  const side=document.getElementById('side');
  if(side&&globalThis.ResizeObserver)new ResizeObserver(()=>resize()).observe(side);

  function updateProgress() {
    const full=discovered()>=1;
    endButton.classList.toggle('complete',full);
    endButton.setAttribute('aria-label',full?'탐험 100% 완료. 탐험 결과 보기':'탐험 마치기');
  }
  function drawRoute(root,selectedIndex=null) {
    const journey=state.journeys[root];if(!journey)return;
    view.classList.add('has-route');document.body.classList.add('route-selected');resize();
    const color=routeColorAt(root),nodes=(journey.trip||[]).map(nodeIndex=>({node:state.nodes[nodeIndex],nodeIndex})).filter(item=>item.node?.awakened);
    empty.hidden=true;
    list.innerHTML=`<div class="f-route-chip" style="--route-color:${color}"><i></i><span>시작 단어: <b>${esc(journey.start||'새 탐험')}</b></span></div>
      <ol>${nodes.map(({node,nodeIndex},index)=>{const interest=getInterest(node),key=node.lang+':'+node.t;return `<li style="--route-color:${color}" data-route-node="${esc(key)}"><span class="f-step">${index+1}</span><button type="button" class="f-word" data-word="${esc(key)}" data-node-index="${nodeIndex}" aria-pressed="false"><span class="f-word-title"><b>${esc(node.t)}</b>${interest.heart?'<span class="f-heart" title="관심 표시">♥</span>':''}</span><small>${esc(node.lang==='ko'?'한국어':'English')}</small></button><div class="f-marks">${interest.memo.trim()?`<button type="button" class="f-note" data-note="${index}" title="메모 보기" aria-label="${esc(node.t)} 메모 보기">▤</button>`:''}</div><p class="f-note-text" data-note-text="${index}" hidden>${esc(interest.memo)}</p></li>`;}).join('')}</ol>${nodes.length?'':'<p class="f-route-empty">이 길에서 만난 외계인이 아직 없다.</p>'}`;
    list.querySelectorAll('.f-word').forEach(button=>button.addEventListener('click',()=>{
      list.querySelectorAll('.f-word').forEach(word=>{word.classList.toggle('selected',word===button);word.setAttribute('aria-pressed',String(word===button));});
      list.querySelectorAll('li').forEach(row=>row.classList.toggle('selected',row.dataset.routeNode===button.dataset.word));
      centerAlien(Number(button.dataset.nodeIndex));
    }));
    list.querySelectorAll('.f-note').forEach(button=>button.addEventListener('click',()=>{
      const note=list.querySelector(`[data-note-text="${button.dataset.note}"]`);note.hidden=!note.hidden;
    }));
    list.querySelectorAll('.f-note').forEach(button=>{
      const showTooltip=()=>{const rect=button.getBoundingClientRect(),width=noteTooltip.offsetWidth||86;noteTooltip.hidden=false;const left=Math.max(8,Math.min(innerWidth-width-8,rect.left+rect.width/2-width/2));const top=rect.top>=40?rect.top-34:rect.bottom+8;noteTooltip.style.left=`${left}px`;noteTooltip.style.top=`${Math.min(innerHeight-34,top)}px`;};
      button.addEventListener('mouseenter',showTooltip);button.addEventListener('focus',showTooltip);
      button.addEventListener('mouseleave',()=>{noteTooltip.hidden=true;});button.addEventListener('blur',()=>{noteTooltip.hidden=true;});
    });
    view.querySelector('.f-planet').textContent=currentPlanet().name;
    if(selectedIndex!==null){const button=list.querySelector(`.f-word[data-node-index="${selectedIndex}"]`);button?.click();}
  }
  function open() {
    const p=progress(),r=rankOf(currentRankScore());
    view.querySelector('.f-planet').textContent=currentPlanet().name;
    view.querySelector('.f-stats').innerHTML=`<div><small>만난 외계인</small><b>${p.met}명</b></div><div><small>밝힌 면적</small><b>${(discovered()*100).toFixed(1)}%</b></div><div><small>계급 <em>${RANKS.length-r.index}급</em></small><b>${esc(r.rank.name)}</b></div>`;
    view.classList.remove('has-route');document.body.classList.remove('route-selected');list.replaceChildren();empty.hidden=false;
    document.body.classList.add('results-open');view.hidden=false;resize();updateProgress();
    view.querySelector('.f-resume').focus({preventScroll:true});
  }
  function close() {view.hidden=true;noteTooltip.hidden=true;document.body.classList.remove('results-open','route-selected');saveOpen=false;resize();}
  view.querySelector('.f-return-planet').addEventListener('click',()=>{
    view.classList.remove('has-route');document.body.classList.remove('route-selected');list.replaceChildren();empty.hidden=false;resize();
  });
  function centerAlien(nodeIndex) {
    const node=state.nodes[nodeIndex];if(!node?.awakened)return;
    focusCamera({lat:node.lat,lon:node.lon},'lock');
  }
  function pickAt(x,y) {
    if(view.hidden||saveOpen)return;
    const sx=x/PX,sy=y/PX;
    for(let nodeIndex=state.nodes.length-1;nodeIndex>=0;nodeIndex--){
      const node=state.nodes[nodeIndex];if(!node.awakened)continue;
      const p=project(vec(node.lat,node.lon));if(!p)continue;
      const f=pose(p,node),mx=f.bx+f.ux*f.h/2,my=f.by+f.uy*f.h/2;
      if(Math.hypot(sx-mx,sy-my)<=Math.max(f.h*.72,7)){
        const root=state.journeys.findIndex(j=>j.trip?.includes(nodeIndex));
        if(root>=0)drawRoute(root,nodeIndex);
        else centerAlien(nodeIndex);
        return;
      }
    }
    const cell=unproject(x,y);
    if(cell<0)return;
    const roots=state.cellRootSets?.[cell]??[],root=roots[0]??state.cellRoots[cell];
    if(Number.isInteger(root)&&root>=0)drawRoute(root);
  }
  cv.addEventListener('pointerdown',event=>{if(event.button===0)pointerStart={x:event.clientX,y:event.clientY};});
  cv.addEventListener('pointermove',event=>{if(pointerStart&&Math.hypot(event.clientX-pointerStart.x,event.clientY-pointerStart.y)>=5)suppressClick=true;});
  cv.addEventListener('pointerup',()=>{if(suppressClick)setTimeout(()=>{suppressClick=false;},0);pointerStart=null;});
  cv.addEventListener('pointercancel',()=>{pointerStart=null;suppressClick=true;setTimeout(()=>{suppressClick=false;},0);});
  cv.addEventListener('click',event=>{if(!suppressClick)pickAt(event.clientX,event.clientY);});

  function exploredJourneys() {
    return state.journeys.map((journey,index)=>({journey,index,nodes:(journey.trip||[]).map(nodeIndex=>state.nodes[nodeIndex]).filter(node=>node?.awakened)})).filter(item=>item.nodes.length);
  }
  function cardRoutePages() {
    const pages=[[]];let used=0;
    for(const item of exploredJourneys()) {
      const height=22+Math.ceil(item.nodes.length/7)*42+4;
      if(pages.at(-1).length>=4||used+height>330){pages.push([]);used=0;}
      pages.at(-1).push(item);used+=height;
    }
    return pages;
  }
  // 탐험 카드도 사이트와 같은 색·글꼴: --bg 바탕, --ui 테두리·제목 칩, --fg 글자, 보조 글자 회색, Galmuri 픽셀 글꼴, 빛 번짐 없음
  const CARD={bg:'#16161c',ui:'#6fdcff',fg:'#f3e2b8',sub:'#9aa7ae',dim:'#3f5560'};
  const cardFont=(size,bold=false)=>`${bold?'bold ':''}${size}px 'Galmuri14','Galmuri11',sans-serif`;
  // 하늘색 제목 칩 (탐험 화면의 '탐험 경로'·행성계 홈의 '행성계'와 같은 모양)
  function cardChip(g,text,x,y,size,align='left') {
    g.font=cardFont(size);const w=g.measureText(text).width+size*.9,h=size*1.5,left=align==='center'?x-w/2:x;
    g.fillStyle=CARD.ui;g.fillRect(left,y-h/2,w,h);
    g.fillStyle=CARD.bg;g.textAlign='center';g.textBaseline='middle';g.fillText(text,left+w/2,y+1);g.textBaseline='alphabetic';
  }
  function cardCanvas(name,pageIndex=0,journeys=cardRoutePages()[pageIndex]) {
    const width=800,height=1120,c=document.createElement('canvas');c.width=width;c.height=height;
    const g=c.getContext('2d');g.fillStyle=CARD.bg;g.fillRect(0,0,width,height);
    // 별: 행성계 홈·탐험 결과 화면과 같은 별밭 (3px 픽셀, 하늘·크림·흐린 남색)
    paintStars(g,width,height,3);
    g.strokeStyle=CARD.ui;g.lineWidth=4;g.strokeRect(22,22,width-44,height-44);
    if(pageIndex>0) {
      cardChip(g,'탐험 경로',width/2,96,32,'center');
      drawCardRoutes(g,56,150,688,920,journeys);
      return c;
    }
    g.fillStyle=CARD.fg;g.textAlign='center';g.font=cardFont(42);g.fillText(name.slice(0,26),width/2,92,690);
    g.fillStyle=CARD.sub;g.font=cardFont(20);g.fillText('탐험 일지',width/2,130);
    drawGlobeSnapshot(c,54,190,450);
    const p=progress(),r=rankOf(currentRankScore()),lx=532,ly=218,lw=218,lh=476;
    g.fillStyle=CARD.ui;g.fillRect(lx,ly,lw,lh);g.fillStyle=CARD.bg;g.fillRect(lx+4,ly+4,lw-8,lh-8);
    cardChip(g,'탐험가 자격증',lx+lw/2,ly+30,16,'center');
    const badge=document.createElement('canvas');badge.width=128;badge.height=160;drawBadge(badge,r.index);g.imageSmoothingEnabled=false;g.drawImage(badge,lx+59,ly+52,100,125);
    g.fillStyle=CARD.ui;g.textAlign='center';g.font=cardFont(22);g.fillText(r.rank.name,lx+lw/2,ly+214,lw-20);
    g.fillStyle=CARD.sub;g.font=cardFont(13);wrapText(g,r.rank.line||'행성을 탐험하고 외계인과 만났다.',lx+lw/2,ly+249,lw-30,21,4);
    g.strokeStyle=CARD.dim;g.lineWidth=2;g.beginPath();g.moveTo(lx+18,ly+360);g.lineTo(lx+lw-18,ly+360);g.stroke();
    g.fillStyle=CARD.sub;g.font=cardFont(13);g.fillText('만난 외계인',lx+lw/2,ly+389);g.fillStyle=CARD.fg;g.font=cardFont(28);g.fillText(`${p.met}명`,lx+lw/2,ly+425);
    g.fillStyle=CARD.sub;g.font=cardFont(13);g.textAlign='center';g.fillText(`밝힌 면적  ${(discovered()*100).toFixed(1)}%`,lx+lw/2,ly+455,lw-18);
    cardChip(g,'탐험 경로',56,722,18);
    drawCardRoutes(g,56,756,688,330,journeys);
    return c;
  }
  function drawCardRoutes(g,x,y,width,height,journeys) {
    const spacing=84,firstX=x+148,routeGap=4,lineGap=42;
    let cursorY=y;
    g.save();g.beginPath();g.rect(x,y,width,height);g.clip();
    journeys.forEach(({journey,index:root,nodes})=>{
      const color=routeColorAt(root),chunks=Math.ceil(nodes.length/7);
      g.textAlign='left';g.textBaseline='middle';g.fillStyle=color;g.font=cardFont(12);
      let previousEnd=null;
      for(let row=0;row<chunks;row++){
        const items=nodes.slice(row*7,row*7+7),lineY=cursorY+22+row*lineGap;
        if(row===0)g.fillText(`시작 단어: ${journey.start||'탐험'}`,x,lineY,120);
        const positioned=items.map((node,index)=>({node,slot:row%2===0?index:6-index,x:firstX+(row%2===0?index:6-index)*spacing}));
        g.save();g.strokeStyle=color;g.lineWidth=4;g.beginPath();
        g.moveTo(positioned[0].x,lineY);
        positioned.slice(1).forEach(item=>g.lineTo(item.x,lineY));
        if(previousEnd){g.moveTo(previousEnd.x,previousEnd.y);g.lineTo(positioned[0].x,lineY);}
        g.stroke();g.restore();
        positioned.forEach(({node,x:alienX})=>{
          drawAlienSnapshot(g,alienX,lineY-16,node,26,32);
          const label=node.t.length>12?node.t.slice(0,11)+'…':node.t;
          g.fillStyle=CARD.fg;g.font=cardFont(10);g.textAlign='center';g.fillText(label,alienX,lineY+20,82);
        });
        const end=positioned.at(-1);previousEnd={x:end.x,y:lineY+lineGap};
      }
      cursorY+=22+chunks*lineGap+routeGap;
    });
    g.restore();
  }
  function wrapText(g,text,x,y,maxWidth,lineHeight,maxLines){const words=String(text).split(/\s+/);let line='',lines=[];for(const word of words){const test=line?line+' '+word:word;if(g.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);lines.slice(0,maxLines).forEach((row,i)=>g.fillText(row,x,y+i*lineHeight,maxWidth));}
  function showSaveForm() {
    saveOpen=true;const modal=view.querySelector('.f-save-modal');modal.hidden=false;
    // 왼쪽에 탐험 카드를 크게 미리 보여 주고(이름을 고치면 바로 바뀐다), 오른쪽에서 이름을 정해 다운로드한다
    const pageCount=cardRoutePages().length;
    modal.innerHTML=`<form class="f-save-box f-save-split"><button type="button" class="f-modal-close" aria-label="닫기">×</button>
      <figure class="f-card-preview"><img alt="탐험 카드 미리보기"><figcaption ${pageCount>1?'':'hidden'}><button type="button" class="f-card-prev" aria-label="이전 장">◀</button><span class="f-card-page"></span><button type="button" class="f-card-next" aria-label="다음 장">▶</button></figcaption></figure>
      <div class="f-save-side"><h2>탐험 카드 저장</h2><p>입력한 이름은 탐험 카드에만 표시된다.</p><label for="f-planet-name">카드에 기록할 행성 이름</label><input id="f-planet-name" maxlength="26" required value="${esc(currentPlanet().name)}" autocomplete="off"><button class="f-create" type="submit">탐험 카드 다운로드</button>${pageCount>1?`<p class="f-card-count">경로가 많아 카드 ${pageCount}장으로 나눠 저장된다.</p>`:''}</div></form>`;
    const previewImg=modal.querySelector('.f-card-preview img'),nameInput=modal.querySelector('input'),pageEl=modal.querySelector('.f-card-page');
    let previewPage=0,previewTimer=0;
    const renderPreview=()=>{
      const name=nameInput.value.trim()||currentPlanet().name;
      previewImg.src=cardCanvas(name,previewPage).toDataURL('image/png');
      pageEl.textContent=`${previewPage+1} / ${pageCount}`;
    };
    nameInput.addEventListener('input',()=>{clearTimeout(previewTimer);previewTimer=setTimeout(renderPreview,150);});
    modal.querySelector('.f-card-prev').onclick=()=>{previewPage=(previewPage+pageCount-1)%pageCount;renderPreview();};
    modal.querySelector('.f-card-next').onclick=()=>{previewPage=(previewPage+1)%pageCount;renderPreview();};
    // 카드의 행성 그림은 화면의 지구본을 옮겨 그린다. 열자마자는 지구본이 아직 안 그려졌을 수 있어 다음 화면에서 한 번 더 그린다
    document.fonts?.load?.(cardFont(42)).then(()=>{if(!modal.hidden)renderPreview();},()=>{});
    renderPreview();requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!modal.hidden)renderPreview();}));
    modal.querySelector('.f-modal-close').onclick=closeSave;
    modal.querySelector('form').addEventListener('submit',event=>{event.preventDefault();const name=modal.querySelector('input').value.trim();if(!name)return;
      const savedKey=`umm.planet-card-saved@${currentPlanet().id}`;
      let savedBefore=savedCards.has(currentPlanet().id);
      try{savedBefore=savedBefore||globalThis.localStorage?.getItem(savedKey)==='true';}catch{}
      if(skipRepeatPromptOnce)skipRepeatPromptOnce=false;
      else if(savedBefore&&typeof globalThis.confirm==='function'&&!globalThis.confirm('이 행성의 카드를 저장한 적이 있다. 현재 모습으로 다시 다운로드하겠는가?'))return;
      const safeName=name.replace(/[\\/:*?"<>|]/g,'-'),pages=cardRoutePages(),totalPages=pages.length;
      const cards=pages.map((routes,index)=>({url:cardCanvas(name,index,routes).toDataURL('image/png'),index}));
      cards.forEach(({url},index)=>{const anchor=document.createElement('a');anchor.href=url;anchor.download=`${safeName}-planet${totalPages>1?`-${index+1}`:''}.png`;anchor.click();});
      savedCards.add(currentPlanet().id);try{globalThis.localStorage?.setItem(savedKey,'true');}catch{}
      // 미리보기는 저장 전에 이미 보여 줬으니, 다운로드가 시작되면 창을 닫는다 (예전 '행성 카드 완성' 화면은 같은 카드를 한 번 더 보여 줬다)
      closeSave();
    });
    modal.querySelector('input').focus({preventScroll:true});
  }
  function closeSave(){const modal=view.querySelector('.f-save-modal');modal.hidden=true;modal.replaceChildren();saveOpen=false;view.querySelector('.f-save').focus({preventScroll:true});}

  endButton.addEventListener('click',open);
  tools.querySelector('.d-replay').addEventListener('click',()=>onReplayTutorial?.());
  view.querySelector('.f-resume').addEventListener('click',()=>{skipRepeatPromptOnce=true;close();});
  // 행성계는 새로 불러오는 화면이라 잠깐 걸린다. 누르자마자 이동 중임을 보여 준다 (피드백 11/30-10: 바로 안 넘어가는 것처럼 보임)
  view.querySelector('.f-exit').addEventListener('click',event=>{
    const button=event.currentTarget;if(button.disabled)return;
    button.disabled=true;button.textContent='행성계로 이동 중…';document.body.classList.add('leaving');
    requestAnimationFrame(()=>requestAnimationFrame(()=>onHome?.()));
  });
  view.querySelector('.f-save').addEventListener('click',showSaveForm);
  addEventListener('keydown',event=>{if(event.key==='Escape'&&!view.hidden){if(saveOpen)closeSave();else close();}});
  return {open,close,isOpen:()=>!view.hidden,tick:updateProgress};
}
