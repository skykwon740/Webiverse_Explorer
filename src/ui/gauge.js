// 첫 접촉 수와 탐사 가산점을 계급 게이지에 반영한다.
// 계급이 바뀌는 지점(RANKS[i].need)마다 동그라미 + 계급 이름. 지난 계급은 채운 원만, 지금 계급 번호(채움+고리), 아직 못 간 계급 번호(빈 원).
// 동그라미 사이 선은 다음 계급까지 만난 만큼 채운다.
import {RANKS,rankOf,gaugeSegments} from '../core/ranks.js';
import {progress,currentRankScore} from '../core/progress.js';

export function createGauge() {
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
    const met=progress().met,score=currentRankScore(),bonus=score-met,r=rankOf(score);
    num.textContent=bonus?`${met}명 · 탐사 +${bonus}점`:`${met}명`;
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
