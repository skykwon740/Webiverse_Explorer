// 행성마다 외계인 생김새를 바꾼다: 몸 색(초록 계열)을 돌리고, 머리 위에 행성별 장식을 붙인다 (피드백 11/30-12).
// 그림 파일은 그대로 두고 불러온 뒤 한 번만 바꾼다. 분홍 얼굴·갈색 머리(빨강이 센 칸)는 건드리지 않는다
// → 깨어난 외계인의 얼굴은 예전처럼 루트 색으로 칠해진다. 장식 색도 빨강이 세지 않게 골라 루트 색에 물들지 않는다.

const PARTS={   // [가운데에서 x, 맨 윗줄에서 y(음수=위), 색]
  antenna:[[-2,-1,'o'],[-2,-2,'o'],[-2,-3,'t'],[1,-1,'o'],[1,-2,'o'],[1,-3,'t']],
  horns:[[-3,-1,'h'],[-4,-2,'h'],[2,-1,'h'],[3,-2,'h']],
  crest:[[-1,-1,'c'],[0,-1,'c'],[-1,-2,'c'],[0,-2,'c'],[0,-3,'c'],[-2,-1,'c'],[1,-1,'c']],
  halo:[[-2,-3,'r'],[-1,-3,'r'],[0,-3,'r'],[1,-3,'r'],[-3,-2,'r'],[2,-2,'r']],
};
const PART_COLOR={o:[42,42,51],t:[111,220,255],h:[223,233,240],c:[126,240,208],r:[245,247,160]};

function rotateHue([r,g,b],deg) {
  r/=255;g/=255;b/=255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;
  if(!d)return [r*255,g*255,b*255];
  const s=d/(1-Math.abs(2*l-1));
  let h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
  h=((h*60+deg)%360+360)%360;
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
  const [a,bb,cc]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return [(a+m)*255,(bb+m)*255,(cc+m)*255];
}
const isGreen=(r,g,b)=>g>r&&g>=b;

// data: RGBA 배열(바로 고친다), w·h: 크기, look: {hue,part}
export function applyLook(data,w,h,look) {
  if(!look)return data;
  if(look.hue) for(let i=0;i<data.length;i+=4) {
    if(!data[i+3]||!isGreen(data[i],data[i+1],data[i+2]))continue;
    const [r,g,b]=rotateHue([data[i],data[i+1],data[i+2]],look.hue);
    data[i]=Math.round(r);data[i+1]=Math.round(g);data[i+2]=Math.round(b);
  }
  const part=PARTS[look.part];
  if(part) {
    let top=-1;
    for(let y=0;y<h&&top<0;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]){top=y;break;}
    const cx=Math.floor(w/2);
    for(const [dx,dy,c] of part) {
      const x=cx+dx,y=top+dy;if(top<0||x<0||x>=w||y<0||y>=h)continue;
      const k=(y*w+x)*4,[r,g,b]=PART_COLOR[c];data[k]=r;data[k+1]=g;data[k+2]=b;data[k+3]=255;
    }
  }
  return data;
}
export function lookCanvas(canvas,look) {
  if(!look||(!look.hue&&!look.part))return canvas;
  const g=canvas.getContext('2d'),img=g.getImageData(0,0,canvas.width,canvas.height);
  applyLook(img.data,canvas.width,canvas.height,look);g.putImageData(img,0,0);return canvas;
}
