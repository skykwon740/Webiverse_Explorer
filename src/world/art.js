// 고화질 픽셀 시안(2026-12-07)의 공용 그림 도구: 색 계단 · 디더 · 노이즈 · 우주 배경.
// 탐험 화면(world/renderer.js)과 행성계(ui/home.js)가 같이 쓴다. 게임 상태는 읽지 않는다.

// 4×4 디더 무늬: 색 계단 사이를 점 무늬로 이어 픽셀 느낌을 지키면서 명암을 부드럽게 한다
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16);
export const bayer=(x,y)=>BAYER[(y&3)<<2|(x&3)];

export function hash(n) {
  n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);
  return ((n^n>>>15)>>>0)/4294967296;
}
const corner=(x,y,z)=>hash(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791));
const ease=t=>t*t*(3-2*t);
export function noise3(x,y,z) {
  const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z),fx=ease(x-xi),fy=ease(y-yi),fz=ease(z-zi);
  const mix=(a,b,t)=>a+(b-a)*t;
  const face=k=>mix(mix(corner(xi,yi,zi+k),corner(xi+1,yi,zi+k),fx),mix(corner(xi,yi+1,zi+k),corner(xi+1,yi+1,zi+k),fx),fy);
  return mix(face(0),face(1),fz);
}
export function fbm(x,y,z,octaves=4) {
  let amp=.5,sum=0,norm=0;
  for(let i=0;i<octaves;i++){sum+=amp*noise3(x,y,z);norm+=amp;amp*=.5;x*=2.03;y*=2.03;z*=2.03;}
  return sum/norm;
}

export const hexRgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function hslRgb(h,s,l) {
  h=((h%360)+360)%360;
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return [r+m,g+m,b+m].map(v=>Math.round(Math.max(0,Math.min(1,v))*255));
}
export function rgbHsl([r,g,b]) {
  r/=255;g/=255;b/=255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;
  if(!d)return [0,0,l];
  const s=d/(1-Math.abs(2*l-1));
  const h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
  return [((h*60)%360+360)%360,s,l];
}
export const mixRgb=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
export const pack=([r,g,b])=>(0xff000000|(b<<16)|(g<<8)|r)>>>0;   // ImageData의 Uint32 한 칸
export const cssRgb=([r,g,b],a=1)=>`rgba(${r},${g},${b},${a})`;

// 색 계단: 어두운 쪽은 파랑·보라 쪽으로, 밝은 쪽은 노랑 쪽으로 색상을 민다. 0 = 가장 어두움
export function ramp([h,s,l],steps=8,{dark=.2,light=2.1,shift=42}={}) {
  return Array.from({length:steps},(_,i)=>{
    const t=i/(steps-1),k=Math.abs(t-.5)*2,target=t<.5?248:52,turn=((target-h+540)%360)-180;
    return hslRgb(h+Math.sign(turn)*Math.min(Math.abs(turn),shift)*k,Math.min(1,s*(t<.5?1+.7*k:1-.3*k)),Math.min(.9,l*(dark+(light-dark)*t)));
  });
}

// 행성 땅: 8단 색 계단 두 벌(얼룩) × 대기가 섞이는 단계, 칸마다 높낮이(-2~2)·얼룩(0·1).
// 탐험 화면과 행성계가 같은 땅을 그린다. tones[얼룩][대기][명암] = [r,g,b]
export function planetGround(planet,cellVec,count) {
  const [h,s,l]=rgbHsl(hexRgb(planet.ground[2])),atmo=hslRgb(h+30,.62,.64);
  const tones=[ramp([h,Math.min(1,s*1.5),l],8),ramp([h+28,Math.min(1,s*1.8),l*.9],8)].map(tone=>[0,.26,.52,.82].map(a=>tone.map(c=>mixRgb(c,atmo,a))));
  const terrain=new Int8Array(count),patch=new Uint8Array(count);
  for(let c=0;c<count;c++) {
    const v=cellVec(c),e=fbm(v[0]*2.3+planet.id*3.1,v[1]*2.3,v[2]*2.3,3),speck=hash(c*31+planet.id*977);
    terrain[c]=(e>.56?1:e<.44?-1:0)+(speck<.14?-1:speck>.93?1:0);
    patch[c]=fbm(v[0]*1.4,v[1]*1.4+planet.id*5.7,v[2]*1.4,2)>.53?1:0;
  }
  return {tones,atmo,terrain,patch};
}

// 우주 배경: 성운(한 번 그려 둠) + 깊이가 다른 별 세 겹 + 반짝임 + 별똥별.
// draw(t, ox, oy): ox·oy 만큼 겹마다 다르게 밀려 멀고 가까운 느낌이 난다. 숫자는 모두 캔버스 픽셀 단위
const PAD=24;
// vivid(행성계, 2026-12-07 아스트로봇 은하 지도 참고): 짙고 뜨거운 구름 덩어리 + 검푸른 틈 + 반짝이 무리
export function createSpace(canvas,{seed=1,hue=215,vivid=false}={}) {
  const g=canvas.getContext('2d');
  let W=0,H=0,nebula=null,stars=[],meteor=null,nextMeteor=2500,rand=seed*7919+1;
  const rnd=()=>hash(rand++);
  function paintNebula(w,h) {
    const layer=document.createElement('canvas');layer.width=w;layer.height=h;
    const lg=layer.getContext('2d'),image=lg.createImageData(w,h),px=new Uint32Array(image.data.buffer);
    const [deep,far,cloudA,cloudB,hot]=vivid
      ?[hslRgb(hue-95,.5,.05),hslRgb(hue-68,.45,.085),hslRgb(hue,.8,.36),hslRgb(hue-62,.62,.27),hslRgb(hue+14,.9,.56)]
      :[hslRgb(hue+18,.42,.055),hslRgb(hue+62,.4,.085),hslRgb(hue-18,.62,.34),hslRgb(hue+92,.55,.36)];
    const scale=3.2/Math.max(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
      const d=bayer(x,y)-.5;
      let c=mixRgb(deep,far,Math.max(0,Math.min(1,Math.round(((x/w)*.45+(y/h)*.55+d*.14)*7)/7)));
      const wx=x*scale,wy=y*scale,warp=fbm(wx*1.7,wy*1.7,seed+9,3)-.5;
      const a=fbm(wx+warp*1.3,wy-warp,seed,5),b=fbm(wx*1.3-warp,wy*1.3+warp*1.2,seed+41,4);
      if(vivid) {
        const la=Math.max(0,Math.min(6,Math.floor((a-.4)*21+d*1.5))),lb=Math.max(0,Math.min(4,Math.floor((b-.48)*17+d*1.5)));
        if(lb)c=mixRgb(c,cloudB,lb*.15);
        if(la)c=mixRgb(c,la>4?hot:cloudA,Math.min(.72,la*.15));
      } else {
        const la=Math.max(0,Math.min(3,Math.floor((a-.5)*15+d*1.3))),lb=Math.max(0,Math.min(3,Math.floor((b-.54)*15+d*1.3)));
        if(la)c=mixRgb(c,cloudA,la*.11);
        if(lb)c=mixRgb(c,cloudB,lb*.1);
      }
      px[y*w+x]=pack(c);
    }
    lg.putImageData(image,0,0);return layer;
  }
  function resize(w,h) {
    if(!w||!h||(w===W&&h===H))return;
    W=w;H=h;canvas.width=w;canvas.height=h;
    nebula=paintNebula(w+PAD*2,h+PAD*2);
    rand=seed*7919+1;stars=[];
    const tones=[['#3b4a6b','#4a4470','#35566a'],['#8fa3c8','#b7a6d6','#7fc4d6'],['#ffffff','#fff1c9','#bfeaff']];
    [[.18,240],[.5,900],[1.15,3200]].forEach(([depth,per],layer)=>{
      for(let i=0;i<w*h/per;i++)stars.push({x:rnd()*w,y:rnd()*h,depth,layer,color:tones[layer][Math.floor(rnd()*3)],
        twinkle:layer>0&&rnd()<.45,rate:.6+rnd()*1.6,phase:rnd()*8});
    });
    // 반짝이 무리: 분홍 수정 조각 같은 별이 한데 모여 제각각 깜빡인다
    if(vivid)for(let n=0;n<w*h/42000;n++) {
      const cx=rnd()*w,cy=rnd()*h;
      for(let i=0;i<16;i++){const a=rnd()*6.283,r=rnd()*rnd()*11;stars.push({x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r*.8,depth:.5,layer:2,
        color:['#ff8fd8','#ffd1f2','#ffffff','#c79bff'][Math.floor(rnd()*4)],twinkle:true,rate:1.5+rnd()*2.5,phase:rnd()*8});}
    }
  }
  const wrap=(v,m)=>((v%m)+m)%m;
  function draw(t,ox=0,oy=0) {
    if(!nebula)return;
    const sec=t/1000;
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    g.drawImage(nebula,Math.round(-PAD+PAD*Math.sin(ox*.02)),Math.round(-PAD+PAD*.6*Math.sin(oy*.03)));
    for(const s of stars) {
      const x=Math.floor(wrap(s.x-ox*s.depth,W)),y=Math.floor(wrap(s.y-oy*s.depth,H));
      const beat=s.twinkle?Math.floor(sec*s.rate+s.phase)%6:2;      // 0 = 꺼짐, 1 = 흐림, 5 = 반짝
      if(beat===0)continue;
      g.globalAlpha=beat===1?.45:1;g.fillStyle=s.color;g.fillRect(x,y,1,1);
      if(s.layer===2&&beat===5){g.globalAlpha=.55;g.fillRect(x-1,y,3,1);g.fillRect(x,y-1,1,3);}
    }
    g.globalAlpha=1;
    // 별똥별: 몇 초에 한 번, 꼬리를 끌며 비스듬히 지나간다
    if(!meteor&&t>nextMeteor)meteor={x:rnd()*W*.8,y:rnd()*H*.35,born:t,dx:.9+rnd()*.5,dy:.45+rnd()*.25};
    if(meteor) {
      const age=(t-meteor.born)/650;
      if(age>=1){meteor=null;nextMeteor=t+5000+rnd()*7000;}
      else for(let i=0;i<14;i++) {
        const k=age*W*.22-i*1.4;if(k<0)break;
        g.globalAlpha=(1-i/14)*(1-age*.6);g.fillStyle=i<3?'#ffffff':'#9fd8ff';
        g.fillRect(Math.round(meteor.x+k*meteor.dx),Math.round(meteor.y+k*meteor.dy),1,1);
      }
      g.globalAlpha=1;
    }
  }
  return {resize,draw,context:g,get width(){return W;},get height(){return H;}};
}
