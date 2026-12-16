// Build only the explicitly allowed public assets. Local data and server code stay private.
import {mkdir,rm,copyFile,cp,readFile,writeFile,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.resolve(root,'deployment','public');
const intended=path.resolve(root,'deployment')+path.sep;if(!out.startsWith(intended)||path.basename(out)!=='public')throw Error('Unexpected build output path');
await rm(out,{recursive:true,force:true});
await mkdir(path.join(out,'vendor'),{recursive:true});
let html=await readFile(path.join(root,'index.html'),'utf8');
const configPath=path.join(root,'deployment','customer.json');
let config={};try{config=JSON.parse(await readFile(configPath,'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
const defaults={companyName:'MokoLabs',productName:'Office AI',workspaceLabel:'업무 워크스페이스',workspaceNotice:'',logoPath:'assets/mokolabs-icon.png'};
if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!Object.hasOwn(defaults,key)))throw Error('고객사 설정 항목을 확인해 주세요.');
config={...defaults,...config};
for(const key of ['companyName','productName','workspaceLabel'])if(typeof config[key]!=='string'||!config[key].trim()||config[key].length>60||/[<>\x00-\x1f]/.test(config[key]))throw Error(key+' 값이 올바르지 않습니다.');
if(typeof config.workspaceNotice!=='string'||config.workspaceNotice.length>240||/[<>\x00-\x1f]/.test(config.workspaceNotice))throw Error('workspaceNotice 값이 올바르지 않습니다.');
if(typeof config.logoPath!=='string'||!/^assets\/[a-zA-Z0-9_-]+\.(png|webp)$/.test(config.logoPath))throw Error('로고는 assets 폴더의 PNG 또는 WebP 파일을 선택해 주세요.');
await access(path.join(root,config.logoPath));
const escapeHtml=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
html=html.replace('aria-label="MokoLabs Office AI"',`aria-label="${escapeHtml(config.companyName+' '+config.productName)}"`)
  .replace('src="assets/mokolabs-icon.png"',`src="${config.logoPath}"`)
  .replace('<span class="brand-word">mokolabs</span>',`<span class="brand-word">${escapeHtml(config.companyName)}</span>`)
  .replace('<span class="brand-product">Office AI</span>',`<span class="brand-product">${escapeHtml(config.productName)}</span>`)
  .replace('<span class="header-tag">업무 워크스페이스</span>',`<span class="header-tag">${escapeHtml(config.workspaceLabel)}</span>`);
// This build targets the cloud; keep its limits and unsupported features explicit.
html=html.replace('문서와 검색 데이터는 이 PC의 서버에 저장됩니다.','문서와 검색 데이터는 클라우드에 저장됩니다.');
html=html.replace('<title>MokoLabs Office AI</title>',`<title>${escapeHtml(config.companyName+' '+config.productName)}</title>`);
if(config.workspaceNotice)html=html.replace(/<div class="demo-alert">[\s\S]*?<\/div>/,`<div class="demo-alert">${escapeHtml(config.workspaceNotice)}</div>`);
html=html.replace('로컬 서버','클라우드');
html=html.replace('<script>','<script>window.OFFICE_CLOUD_INVITES=true;');
html=html.replace('직원마다 서로 다른 임시 비밀번호를 발급해요. 직원에게 안전하게 전달해 주세요.','직원 이메일로 초대 링크를 보내고, 직원이 직접 비밀번호를 설정해요.');
html=html.replace('<button type="submit">직원 추가</button>','<button type="submit">초대 메일 보내기</button>');
html=html.replace('<button class="secondary" id="reset">샘플 문서 복원</button>','<button class="secondary" id="reset" hidden>샘플 문서 복원</button>');
await writeFile(path.join(out,'index.html'),html,'utf8');
await cp(path.join(root,'assets'),path.join(out,'assets'),{recursive:true});
const pdf=path.join(root,'node_modules','pdfjs-dist'),pdfOut=path.join(out,'vendor','pdfjs');
await mkdir(pdfOut,{recursive:true});
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs'])await copyFile(path.join(pdf,'build',file),path.join(pdfOut,file));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(path.join(pdf,dir),path.join(pdfOut,dir),{recursive:true});
await copyFile(path.join(pdf,'LICENSE'),path.join(pdfOut,'LICENSE'));
console.log('Cloud assets built: index.html and PDF.js only.');
