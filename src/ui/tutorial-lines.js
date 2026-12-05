// 튜토리얼 1/4에서 입력 뒤 외계인이 놓이지 않았을 때의 무전 대사. DOM 없이 판별만 한다.
// 위키백과에 없는 단어(core/messages.js의 NOT_FOUND_MESSAGE)와 통신 장애를 가른다.
import {NOT_FOUND_MESSAGE} from '../core/messages.js';

// word: 입력한 단어. 있으면 "[단어] 외계인을 찾지 못했다…"로 그 단어를 넣어 말한다 (사용자 확정 문구 12/05)
export function inputRetryLine(message,word='') {
  if(message&&message!==NOT_FOUND_MESSAGE)return '통신 장애 발생. 연결을 확인하고 다시 입력하라.';
  return word?`${word} 외계인을 찾지 못했다. 다른 관심사를 입력해야 한다.`:NOT_FOUND_MESSAGE;
}
