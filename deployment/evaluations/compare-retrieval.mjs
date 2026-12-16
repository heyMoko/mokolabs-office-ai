import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {selectEvidence}=require('../../assets/retrieval.js');
const dir=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(dir,'../..');
const cases=JSON.parse(await readFile(path.join(dir,'rag-golden-set.json'),'utf8'));
const cache=JSON.parse(await readFile(path.join(dir,'results/openai/rag-embedding-cache.json'),'utf8'));
const names=(await readdir(path.join(root,'sample-documents'))).filter(n=>n.endsWith('.txt')).sort();
const chunks=[];
for(const name of names){const text=await readFile(path.join(root,'sample-documents',name),'utf8');for(const paragraph of text.split(/\n\s*\n/)){const part=paragraph.trim();for(let i=0;i<part.length;i+=1500)if(part.slice(i,i+1500).trim())chunks.push({name,part:part.slice(i,i+1500)})}}
if(chunks.length!==cache.documentVectors.length||cases.length!==cache.queryVectors.length)throw Error('캐시 크기가 평가 자료와 다릅니다.');
function cosine(a,b){if(!a||!b||a.length!==b.length)return -1;let d=0,x=0,y=0;for(let i=0;i<a.length;i++){d+=a[i]*b[i];x+=a[i]**2;y+=b[i]**2}return x&&y?d/Math.sqrt(x*y):-1}
for(const threshold of [0.4,0.5]){
  const totals={beforeAny:0,afterAny:0,beforeAll:0,afterAll:0};
  for(let i=0;i<cases.length;i++){
    const item=cases[i],hits=chunks.map((c,j)=>({...c,score:cosine(cache.queryVectors[i],cache.documentVectors[j])})).filter(c=>c.score>=threshold).sort((a,b)=>b.score-a.score);
    const before=new Set(hits.slice(0,3).map(h=>h.name)),after=new Set(selectEvidence(item.query,hits).map(h=>h.name));
    const any=s=>item.expectedSources.some(n=>s.has(n)),all=s=>item.expectedSources.length>0&&item.expectedSources.every(n=>s.has(n));
    if(any(before))totals.beforeAny++;if(any(after))totals.afterAny++;if(all(before))totals.beforeAll++;if(all(after))totals.afterAll++;
    if(any(before)!==any(after)||all(before)!==all(after))console.log(threshold,item.id,'이전', [...before].join(', '),'변경', [...after].join(', '));
  }
  console.log('기준',threshold,'질문',cases.length,totals);
}
