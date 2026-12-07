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
html=html.replace('가상 자료용 로컬 프로토타입 · 문서와 임베딩은 이 PC의 서버에 저장됩니다.','클라우드 데모 · 문서와 임베딩은 클라우드에 저장됩니다.');
html=html.replace('로컬 PC에서만 동작하는 권한 실험이에요.','클라우드 환경의 권한 실험이에요.');
html=html.replace('로컬 서버','클라우드');
await writeFile(path.join(out,'index.html'),html,'utf8');
const pdf=path.join(root,'node_modules','pdfjs-dist'),pdfOut=path.join(out,'vendor','pdfjs');
await mkdir(pdfOut,{recursive:true});
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])await copyFile(path.join(pdf,'build',file),path.join(pdfOut,file));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(path.join(pdf,dir),path.join(pdfOut,dir),{recursive:true});
await copyFile(path.join(pdf,'LICENSE'),path.join(pdfOut,'LICENSE'));
console.log('Cloud assets built: index.html and PDF.js only.');
