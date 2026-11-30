// 외계인 문서의 이미지 목록: 위키백과 REST media-list (CORS 허용, 2026-11-25 확인).
// 아이콘·로고·문서 파일처럼 그림 자료가 아닌 것은 거르고, 썸네일 주소만 돌려준다.
const SHOWABLE = /\.(?:jpe?g|png|gif|webp)$/i;
const NOT_A_PICTURE = /(?:icon|logo|symbol|flag[_ ]of|ambox|padlock|wikt|wikiquote|commons-|question[_ ]book|disambig|stub|portal|edit-)/i;
const MIN_WIDTH = 60;
const MAX_IMAGES = 32;   // 격자 4칸 × 8줄. 피드백 12/01: "개수를 더 많게, 꽉 차게"
const COLUMNS = 4;

export function pickImages(items, { max = MAX_IMAGES } = {}) {
  const seen = new Set(), picked = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (picked.length >= max) break;
    if (item?.type !== 'image' || item.showInGallery === false || typeof item.title !== 'string') continue;
    const name = item.title.replace(/^[^:]+:/, '');
    if (!SHOWABLE.test(name) || NOT_A_PICTURE.test(name) || seen.has(item.title)) continue;
    const src = item.srcset?.[0]?.src;
    if (typeof src !== 'string' || !src) continue;
    const width = Number(src.match(/\/(\d+)px-[^/]*$/)?.[1]);
    if (width < MIN_WIDTH) continue;
    seen.add(item.title);
    picked.push({ src: src.startsWith('//') ? 'https:' + src : src, alt: String(item.caption?.text || name.replace(/_/g, ' ')).slice(0, 200) });
  }
  return picked;
}

// 문서가 없으면 빈 목록, 요청이 실패하면 오류
export async function imageList(lang, title) {
  const response = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title.replace(/ /g, '_'))}`);
  if (response.status === 404) return [];
  if (!response.ok) throw new Error('위키백과 응답을 받지 못했습니다.');
  return pickImages((await response.json()).items);
}

// 위키백과 문서 그림이 적을 때(대부분 1~3장) 위키미디어 공용(Commons)에서 같은 단어로 찾은 그림을 덧붙인다.
// 한 격자에 합쳐 보여 준다 (피드백 11/30-3: "이미지는 왜 3개만 뜨나요? 합쳐져 있으면 안 되나요?").
// Commons API는 origin=* 로 CORS가 열려 있다. 실패해도 위키백과 그림은 그대로 보여 준다.
export function pickCommons(pages, { max = MAX_IMAGES } = {}) {
  const picked = [];
  for (const page of Object.values(pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
    if (picked.length >= max) break;
    const info = page?.imageinfo?.[0], name = String(page?.title ?? '').replace(/^[^:]+:/, '');
    if (!info?.thumburl || !SHOWABLE.test(name) || NOT_A_PICTURE.test(name)) continue;
    picked.push({ src: info.thumburl, alt: name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').slice(0, 200), file: name });
  }
  return picked;
}
export async function commonsImages(title, { max = MAX_IMAGES } = {}) {
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', generator: 'search', gsrsearch: title, gsrnamespace: '6', gsrlimit: String(Math.min(50, max + 12)),
    prop: 'imageinfo', iiprop: 'url', iiurlwidth: '320', format: 'json', origin: '*',
  });
  const response = await fetch(url);
  if (!response.ok) throw new Error('위키미디어 공용 응답을 받지 못했습니다.');
  return pickCommons((await response.json()).query?.pages, { max });
}
// 위키백과 문서 그림 먼저, 모자라면 공용 그림으로 MAX_IMAGES장까지 채운다. 같은 파일은 한 번만.
export async function allImages(lang, title, { max = MAX_IMAGES } = {}) {
  const own = await imageList(lang, title);
  if (own.length >= max) return own.slice(0, max);
  let extra = [];
  try { extra = await commonsImages(title, { max }); } catch {}
  const seen = new Set(own.map(image => decodeURIComponent(image.src.split('/').pop() ?? '').replace(/^\d+px-/, '')));
  const merged = [...own, ...extra.filter(image => !seen.has(image.file) && seen.add(image.file))].slice(0, max).map(({ src, alt }) => ({ src, alt }));
  return fillRows(merged);
}
// 마지막 줄이 비지 않게 칸 수(4)의 배수로 자른다. 한 줄도 못 채우면 있는 그대로.
export function fillRows(list, columns = COLUMNS) {
  return list.length > columns ? list.slice(0, list.length - list.length % columns) : list;
}
