// Shared rank badge used by promotion banners and the optional briefing UI.
import {RANKS} from '../core/ranks.js';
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
// Exploration returns directly to the galaxy. The galaxy is the results view.
export function createEnding({onReplayTutorial,onHome}={}) {
  const tools=document.createElement('div');tools.className='d-tools d-galaxy-tools';
  tools.innerHTML='<button type="button" class="d-end">행성계로 돌아가기</button><button type="button" class="d-replay">튜토리얼 다시 보기</button>';
  document.getElementById('side')?.append(tools);
  tools.querySelector('.d-end').addEventListener('click',()=>onHome?.());
  tools.querySelector('.d-replay').addEventListener('click',()=>onReplayTutorial?.());
  return {open:()=>onHome?.(),close(){},isOpen:()=>false,tick(){}};
}
