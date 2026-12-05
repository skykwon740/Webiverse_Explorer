// 무전 대사에는 [다음 ▶] 버튼이 없다. 설명 대사는 창을 눌러야 넘어가고, 저절로 넘어가지 않는다 (2026-12-05)
import assert from 'node:assert/strict';
import fs from 'node:fs';

const radio=fs.readFileSync(new URL('../src/ui/radio.js',import.meta.url),'utf8');
assert.equal(/readTime|setTimeout\(release/.test(radio),false,'읽는 시간이 지나도 저절로 넘어가지 않는다');
assert.match(radio,/function waitRead\(resolve\) \{ waitClick=resolve;moreEl\.hidden=false; \}/,'창을 누를 때까지 기다린다');
assert.equal(/다음 ▶|<button[^>]*d-more/.test(radio),false,'다음 버튼이 없다');
assert.ok(radio.includes('class="d-more" aria-hidden="true" hidden>▶'),'설명 대사를 읽는 동안 ▶ 표시 (창을 누르면 넘어감)');
assert.ok(radio.includes('<button type="button" class="d-skip">튜토리얼 건너뛰기</button>'),'왼쪽 아래 글자 버튼 (피드백 12/05-23)');
console.log('PASS radio-read-time');
