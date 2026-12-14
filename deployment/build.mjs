// Build only the explicitly allowed public assets. Local data and server code stay private.
import {mkdir,rm,copyFile,cp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.resolve(root,'deployment','public');
const intended=path.resolve(root,'deployment')+path.sep;if(!out.startsWith(intended)||path.basename(out)!=='public')throw Error('Unexpected build output path');
await rm(out,{recursive:true,force:true});
await mkdir(path.join(out,'vendor'),{recursive:true});
let html=await readFile(path.join(root,'index.html'),'utf8');
// This build targets the cloud; keep its limits and unsupported features explicit.
html=html.replace('데모 환경 · 문서 원본과 검색용 데이터는 현재 실행 환경에 저장됩니다. 질문과 검색된 문단은 답변 생성을 위해 Google AI로 전송됩니다.','클라우드 데모 · 문서 원본과 검색용 데이터는 클라우드에 저장됩니다. 질문과 검색된 문단은 답변 생성을 위해 Google AI로 전송됩니다.');
html=html.replace('로컬 서버','클라우드');
html=html.replace('<script>','<script>window.OFFICE_CLOUD_INVITES=true;');
html=html.replace('직원마다 서로 다른 임시 비밀번호를 발급해요. 직원에게 안전하게 전달해 주세요.','직원 이메일로 초대 링크를 보내고, 직원이 직접 비밀번호를 설정해요.');
html=html.replace('<button type="submit">직원 추가</button>','<button type="submit">초대 메일 보내기</button>');
await writeFile(path.join(out,'index.html'),html,'utf8');
const pdf=path.join(root,'node_modules','pdfjs-dist'),pdfOut=path.join(out,'vendor','pdfjs');
await mkdir(pdfOut,{recursive:true});
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])await copyFile(path.join(pdf,'build',file),path.join(pdfOut,file));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(path.join(pdf,dir),path.join(pdfOut,dir),{recursive:true});
await copyFile(path.join(pdf,'LICENSE'),path.join(pdfOut,'LICENSE'));
console.log('Cloud assets built: index.html and PDF.js only.');
