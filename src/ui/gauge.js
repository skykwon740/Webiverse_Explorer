// 첫 접촉 수와 탐사 가산점을 계급 게이지에 반영한다.
// 계급이 바뀌는 지점(RANKS[i].need)마다 동그라미 + 계급 이름. 지난 계급은 채운 원만, 지금 계급 번호(채움+고리), 아직 못 간 계급 번호(빈 원).
// 동그라미 사이 선은 다음 계급까지 만난 만큼 채운다.
import {RANKS,rankOf,gaugeSegments} from '../core/ranks.js';
import {progress,currentRankScore} from '../core/progress.js';
import {state,exploredCount} from '../core/state.js';

// 계급 게이지 위 '밝힌 칸 수' 막대: 행성 전체 칸 중 탐색한 칸 비율 (2026-12-05).
// 캐릭터가 걸을 때마다 칸이 밝혀지므로 칸 배열이 바뀌었을 때만 다시 센다
// 칸이 2,562개라 처음엔 아주 작다 (한 칸 ≈ 0.04%): 1% 아래는 소수 둘째 자리까지, 하나라도 밝혔으면 0이 아니게. 다 밝히기 전에는 100%로 올리지 않는다
export function areaText(share) {
  const pct=Math.max(0,Math.min(1,share))*100;
  if(pct===0)return '0%';
  if(pct<1)return `${Math.max(.01,Math.round(pct*100)/100).toFixed(2)}%`;
  return `${(pct<100?Math.floor(pct*10)/10:100).toFixed(1)}%`;
}
// '5/2,562 (0.20%)': 밝힌 칸 / 전체 칸 (비율)
export const countText=(count,total)=>`${count.toLocaleString('en-US')}/${total.toLocaleString('en-US')} (${areaText(total?count/total:0)})`;
function createAreaBar() {
  const num=document.getElementById('areaNum'),bar=document.getElementById('areaBar'),fill=bar?.querySelector?.('i');
  if(!num||!bar)return;
  bar.setAttribute('role','meter');bar.setAttribute('aria-label','밝힌 칸 수');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');
  let seen=null;
  const update=()=>{
    if(state.cells===seen)return;seen=state.cells;
    const count=exploredCount(),total=state.cells.length,share=total?count/total:0,text=countText(count,total);
    num.textContent=text;if(fill)fill.style.width=share>0?`max(2px,${share*100}%)`:'0';
    bar.setAttribute('aria-valuenow',(share*100).toFixed(2));bar.setAttribute('aria-valuetext',`전체 ${total}칸 중 ${count}칸 (${areaText(share)})`);
  };
  update();setInterval(update,400);
}

export function createGauge() {
  createAreaBar();
  const meter=document.getElementById('meter'),num=document.getElementById('foundNum'),name=document.getElementById('foundRank');
  if(!meter)return {update(){}};
  const max=RANKS.at(-1).need,at=need=>`${need/max*100}%`;
  meter.classList.add('stepper');
  if(name)name.hidden=true;   // 계급 이름은 단계 표시 안에 있다
  const fills=gaugeSegments(0).map(({from,to})=>{
    const track=document.createElement('span'),fill=document.createElement('i');
    track.className='step-track';track.style.left=at(from);track.style.width=`${(to-from)/max*100}%`;
    track.append(fill);meter.append(track);return fill;
  });
  const steps=RANKS.map((rank,i)=>{
    const step=document.createElement('span'),dot=document.createElement('b'),label=document.createElement('small');
    step.className='step';step.style.left=at(rank.need);
    if(i===0)step.classList.add('first');if(i===RANKS.length-1)step.classList.add('last');
    dot.className='step-dot';label.className='step-name';
    // 계급 표시: 낮은 계급부터 4급 → 1급 (결과·홈과 같은 말). 숫자만 두지 않고 'N급'으로
    label.innerHTML=`<b class="step-grade">${RANKS.length-i}급</b> ${rank.name}`;
    step.append(dot,label);meter.append(step);return {step,dot};
  });
  function update() {
    const met=progress().met,score=currentRankScore(),r=rankOf(score);
    num.textContent=`${met}명`;   // '· 탐사 +N점'은 뺐다 (2026-12-05). 계급 점수에는 그대로 들어간다
    meter.setAttribute('role','meter');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax',String(max));
    meter.setAttribute('aria-valuenow',String(Math.min(score,max)));meter.setAttribute('aria-label','계급 점수');
    meter.setAttribute('aria-valuetext',`${score}점, ${r.rank.name}${r.next?` (다음 계급 ${r.next.name}까지 ${r.left}점)`:''}`);
    gaugeSegments(score).forEach((s,i)=>{fills[i].style.width=`${s.fill*100}%`;});
    steps.forEach(({step,dot},i)=>{
      const state=i<r.index?'done':i===r.index?'now':'next';
      step.dataset.state=state;dot.textContent='';   // 동그라미 안 숫자는 뺐다 (피드백 11/30-7: 왜 숫자가 있는지 모르겠음)
    });
  }
  update();
  return {update};
}
