// 캐릭터 머리 위에서 떠올랐다 사라지는 짧은 글 (예: 가족에게 도착해 새로 밝힌 칸 '+11칸', 2026-12-05)
// at(): 지금 띄울 화면 좌표 {x,y}(px). 도착 뒤에도 카메라가 움직이므로 사라질 때까지 매 프레임 캐릭터를 따라간다
export function floatText(text,at,{life=1600,kind=''}={}) {
  const doc=globalThis.document;if(!doc?.createElement)return null;
  const el=doc.createElement('span');
  el.className=kind?`float-text ${kind}`:'float-text';el.setAttribute('aria-hidden','true');el.textContent=text;
  const place=()=>{
    const p=at();
    if(p){el.style.left=p.x+'px';el.style.top=p.y+'px';el.style.visibility='';}
    else el.style.visibility='hidden';   // 캐릭터가 지구 뒤편으로 가면 숨긴다
  };
  const follow=()=>{if(el.isConnected){place();globalThis.requestAnimationFrame?.(follow);}};
  place();doc.body.append(el);globalThis.requestAnimationFrame?.(follow);
  const done=()=>el.remove();
  el.addEventListener?.('animationend',done,{once:true});
  setTimeout(done,life+200);   // 애니메이션이 꺼져 있어도 남지 않게
  return el;
}
