import test from 'node:test';import assert from 'node:assert/strict';import {readFile,readdir} from 'node:fs/promises';import {extractOffice} from '../worker/extract.mjs';
const hwp='테스트_PDF/모코오피스_비품신청_테스트.hwp';let hwpAvailable=true;try{await readFile(hwp)}catch{hwpAvailable=false}let wordFile=null;try{wordFile=(await readdir('테스트_Word')).find(x=>x.endsWith('.docx'))}catch{}
test('extracts the existing HWP sample',{skip:!hwpAvailable},async()=>{const text=await extractOffice(await readFile(hwp),'hwp');assert.ok(text.length>50)});
test('extracts the existing DOCX sample',{skip:!wordFile},async()=>{const text=await extractOffice(await readFile('테스트_Word/'+wordFile),'docx');assert.ok(text.length>50)});
test('rejects a mislabeled Word file',async()=>{await assert.rejects(extractOffice(Buffer.from('bad document'),'docx'))});
