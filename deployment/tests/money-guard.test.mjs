import test from 'node:test';
import assert from 'node:assert/strict';
import {amounts,guardMoneyAnswer} from '../worker/money-guard.mjs';
const source={text:'VAT 제외 총 발주금액이 3,000,000원 이하이면 구매팀장이 승인합니다. 3,000,000원을 초과하고 10,000,000원 이하이면 구매팀장과 재무팀장이 승인합니다. 10,000,000원을 초과하면 구매팀장, 재무팀장 및 사업 책임자의 승인이 필요합니다.'};
test('discount checks the question amount instead of a source example',()=>{
  const question='표준가 1,000만원에서 8% 할인 시 최종 제안 금액은?';
  const sources=[{text:'할인 예시 1,000,000원에 8% 할인하면 920,000원입니다.'}];
  assert.match(guardMoneyAnswer(question,sources,'최종 제안가는 920,000원입니다.'),/검증하지 못했/);
  assert.equal(guardMoneyAnswer(question,sources,'최종 제안가는 9,200,000원입니다.'),'최종 제안가는 9,200,000원입니다.');
});
test('Korean won notation and numeric equivalents',()=>{
  assert.equal(amounts('1,000만원(10,000,000원)')[0].value,10000000);
  assert.equal(amounts('1,000,000원')[0].value,1000000);
});
test('purchase approval respects inclusive boundaries',()=>{
  for(const [amount,expected] of [['300만원','구매팀장입니다'],['1,000만원','구매팀장과 재무팀장입니다'],['1,000만 1원','사업 책임자입니다']]){
    assert.ok(guardMoneyAnswer('발주 '+amount+' 승인',[source],'잘못된 답변').includes(expected));
  }
});
test('inconsistent monetary output and unrecognized rules are withheld',()=>{
  assert.match(guardMoneyAnswer('금액은?',[],'1,000,000원(1,000만원)'),/보류/);
  assert.match(guardMoneyAnswer('발주 1,000만원 승인',[{text:'담당자 확인'}],'승인 완료'),/확인하지 못/);
});
