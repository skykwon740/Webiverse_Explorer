// 알파 피드백 반영 검토(11/25)에서 나온 결함 고침의 회귀 검사
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {search,matchTitle} from '../src/content/wikipedia.js';

// 1. 단어 → 문서 (12/06): 제목 바로 찾기(넘겨주기 포함) → 띄어쓰기·대소문자·괄호만 다른 검색 제목 → 없으면 '없음'
const results={'웹프개탐험':['미국','아폴로 11호','크리스토퍼 콜럼버스'],'이정은':['이정은 (1970년)','이정은','이정은 (1973년)'],
  '농구 경기':['농구','농구 코트'],'aespa':['Aespa','카리나 (가수)'],'고양이':['고양이','고양잇과'],'블랙핑크 콘서트':['본 핑크 월드 투어','리사'],
  '웹프개 탐험':['미국','탐험'],'인간':['사람','인간의 음경','인간의 성'],'뉴욕시':['뉴욕 시','뉴욕주'],'금성인':['금성인의 역사','금성']};
const pages={'블랙핑크':{title:'블랙핑크'},'고양이':{title:'고양이'},'사람':{title:'사람'}};
const redirects={'인간':'사람'};
const asked=[];
globalThis.fetch=async url=>{
  const p=new URL(url).searchParams,q=p.get('srsearch');
  if(p.get('titles')) {
    const t=p.get('titles');asked.push('title:'+t);
    const to=redirects[t]??t,page=pages[to];
    return {ok:true,json:async()=>({query:{redirects:redirects[t]?[{from:t,to}]:undefined,pages:{[page?1:-1]:page??{title:to,missing:''}}}})};
  }
  asked.push('search:'+q);
  return {ok:true,json:async()=>({query:{search:(results[q]??[]).map(title=>({title}))}})};
};
assert.equal(await search('ko','인간'),'사람','a redirect title goes to its page (not "인간의 음경")');
assert.deepEqual(asked,['title:인간'],'A title found directly needs no full-text search');
assert.equal(await search('ko','고양이'),'고양이');
assert.equal(await search('ko','뉴욕시'),'뉴욕 시','spacing differences still match');
assert.equal(await search('ko','이정은'),'이정은 (1970년)','a title with a qualifier in brackets still matches');
assert.equal(await search('en','aespa'),'Aespa','case is ignored');
assert.equal(await search('ko','웹프개탐험'),undefined,'unrelated full-text hits mean the word is not in Wikipedia');
assert.equal(await search('ko','금성인'),undefined,'a title that only holds the input does not count');
assert.equal(await search('ko','농구 경기'),undefined,'a title inside the input does not count');
assert.equal(await search('ko','블랙핑크 콘서트'),undefined,'a word of the input with its own page is not used');
assert.equal(await search('ko','웹프개 탐험'),undefined);
assert.equal(await search('ko','없는검색어'),undefined);
assert.equal(await search('ko','  '),undefined);
assert.equal(matchTitle('  ',['미국']),undefined);

// 2. 메모: '메모 · 자동 저장'은 메모 칸 안 보기 글자로 보인다(사용자 요청 11/30). label은 숨겨진 채 이름으로 남는다. 하트 저장 실패는 기존 하트 문구
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.match(html,/<label for="memoText"[^>]*>메모 · 자동 저장<\/label>/);   // 화면엔 안 보여도 화면 읽기 프로그램용 이름은 남는다
assert.match(html,/<textarea id="memoText"[^>]*placeholder="메모 · 자동 저장"/);
assert.equal(html.includes('memoSave'),false);   // 12/05 정보창 수정 24: 저장 버튼 빼고 자동 저장으로
assert.equal(html.includes('다른 장소로 이동하기 전에 저장해 주세요'),false);
const memo=fs.readFileSync(new URL('../src/ui/memo.js',import.meta.url),'utf8');
assert.match(memo,/else status\.textContent=HEART_FAILED;/);
assert.match(memo,/HEART_FAILED='관심 표시를 저장하지 못했다\. 브라우저 저장 공간을 확인하라\.'/);
console.log('PASS: not-in-Wikipedia words are not replaced by unrelated full-text hits, memo label kept, heart save failure keeps its own message.');
// 3. 소리 끄기 토글은 없다 (사용자 결정 11/25 「토글 빼기」). 발걸음 소리는 항상 켜져 있다
assert.equal(/id="sound"/.test(html),false);
const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
assert.match(app,/createFootsteps\(\{enabled:true\}\)/);assert.equal(app.includes('umm.sound'),false);
console.log('PASS: no sound toggle; footsteps always on.');
