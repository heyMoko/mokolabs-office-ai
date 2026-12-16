import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {selectEvidence,citedIndexes}=require('../../assets/retrieval.js');

test('only cited sources are shown with original numbering',()=>{
  assert.deepEqual(citedIndexes('조건은 [자료 3]에 있고 예외는 [자료 1, 자료 3]입니다. [자료 9]',3),[0,2]);
  assert.deepEqual(citedIndexes('확인할 수 없습니다.',3),[]);
  assert.deepEqual(citedIndexes('[자료 0] [자료 2, 3]',3),[1,2]);
});

test('related evidence from another document is selected before a near-duplicate',()=>{
  const hits=[
    {docId:'a',name:'할인 규정',part:'할인 승인 절차',score:0.82},
    {docId:'a',name:'할인 규정',part:'할인 승인 담당자',score:0.81},
    {docId:'a',name:'할인 규정',part:'할인 승인 기록',score:0.80},
    {docId:'b',name:'직원 안내',part:'할인 신청 방법',score:0.79}
  ];
  const selected=selectEvidence('할인 신청과 승인',hits);
  assert.equal(selected.length,3);
  assert.ok(selected.some(item=>item.docId==='b'));
  assert.equal(selected[0].docId,'a');
});

test('document diversity does not replace a substantially stronger match',()=>{
  const hits=[
    {docId:'a',name:'반품',part:'반품 신청 기간',score:0.91},
    {docId:'a',name:'반품',part:'반품 신청 예외',score:0.88},
    {docId:'b',name:'무관한 문서',part:'사내 식당 안내',score:0.55}
  ];
  assert.deepEqual(selectEvidence('반품 신청',hits,2).map(item=>item.docId),['a','a']);
});
