// HWP 5 text extraction in a short-lived, memory-limited child process.
// hwp.js (Apache-2.0): based on Hancom's public HWP document format specification.
const CFB=require('cfb');
const {parse}=require('hwp.js');
const chunks=[];let size=0;
process.stdin.on('data',chunk=>{size+=chunk.length;if(size>5_000_000){process.stdin.destroy();process.exitCode=1;return}chunks.push(chunk)});
process.stdin.on('end',()=>{try{
  const input=Buffer.concat(chunks);let container;try{container=CFB.read(input,{type:'buffer'})}catch{throw Error('HWP 파일을 읽지 못했어요. 파일이 손상되었거나 지원하지 않는 형식일 수 있어요.')}const entry=CFB.find(container,'FileHeader');
  if(!entry||!entry.content||entry.content.length<40)throw Error('HWP 5 형식의 파일이 아니거나 파일이 손상되었어요.');
  const header=Buffer.from(entry.content);if(!header.subarray(0,32).toString('ascii').startsWith('HWP Document File'))throw Error('지원하지 않는 한글 문서 형식이에요.');
  const flags=header.readUInt32LE(36);if(flags&((1<<1)|(1<<2)|(1<<4)|(1<<8)|(1<<10)))throw Error('암호화되었거나 배포·보안 설정이 있는 HWP는 읽을 수 없어요.');
  const document=parse(input,{type:'buffer'}),paragraphs=[];
  function visit(node,depth){if(!node||depth>50)return;if(Array.isArray(node)){for(const item of node)visit(item,depth+1);return}if(typeof node!=='object')return;
    if(Array.isArray(node.content)&&node.content.some(c=>c&&typeof c.type==='number'&&'value' in c)){
      const text=node.content.map(c=>typeof c.value==='string'?c.value:(c.type===0&&c.value===9?'\t':'')).join('').trim();if(text)paragraphs.push(text);
      visit(node.controls,depth+1);return;
    }
    if(Array.isArray(node.content))visit(node.content,depth+1);if(Array.isArray(node.items))visit(node.items,depth+1);
  }
  for(const section of document.sections||[])visit(section.content,0);
  const text=paragraphs.join('\n\n');if(!text.trim())throw Error('읽을 수 있는 본문 텍스트를 찾지 못했어요. 이미지 문서는 OCR이 필요해요.');if(text.length>2_000_000)throw Error('추출된 텍스트가 너무 커서 등록할 수 없어요.');
  process.stdout.write(JSON.stringify({text}));
}catch(error){process.stdout.write(JSON.stringify({error:error.message||'HWP를 읽지 못했어요.'}));process.exitCode=1}});
