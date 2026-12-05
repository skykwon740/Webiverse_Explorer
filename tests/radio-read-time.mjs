// 무전 대사에는 [다음 ▶] 버튼이 없다. 설명 대사는 다 읽을 시간(약 2~4초)이 지나면 넘어간다 (피드백 12/05-22)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readTime} from '../src/ui/radio.js';

assert.equal(readTime('지금부터 훈련을 시작한다.'),2000,'짧은 줄도 2초는 준다');
assert.equal(readTime('가'.repeat(200)),4000,'긴 줄도 4초를 넘지 않는다');
const mid=readTime('외계인들은 가족으로 이어져 있다. 가족을 따라가며 다양한 외계인을 만나는 것이 너의 임무다.');
assert.ok(mid>2000&&mid<4000,'글자 수에 따라 늘어난다');
const radio=fs.readFileSync(new URL('../src/ui/radio.js',import.meta.url),'utf8');
assert.equal(/다음 ▶|<button[^>]*d-more/.test(radio),false,'다음 버튼이 없다');
assert.ok(radio.includes('class="d-more" aria-hidden="true" hidden>▶'),'설명 대사를 읽는 동안 ▶ 표시 (창을 누르면 넘어감)');
assert.ok(radio.includes('<button type="button" class="d-skip">튜토리얼 건너뛰기</button>'),'왼쪽 아래 글자 버튼 (피드백 12/05-23)');
console.log('PASS radio-read-time');
