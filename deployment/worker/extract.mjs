import CFB from 'cfb';
import {parse} from 'hwp.js';
import WordExtractor from 'word-extractor';
import {Buffer} from 'node:buffer';
export async function extractOffice(bytes,format){
  if(bytes.length>5_000_000||!bytes.length)throw Error('5MB 이하의 파일을 선택해 주세요.');
  const input=Buffer.from(bytes);let text='';
  if(format==='hwp'){
    let c;try{c=CFB.read(input,{type:'buffer'})}catch{throw Error('HWP 파일을 읽지 못했어요.')}
    const headerEntry=CFB.find(c,'FileHeader');if(!headerEntry?.content||headerEntry.content.length<40)throw Error('HWP 5 형식이 아니에요.');
    const header=Buffer.from(headerEntry.content);if(!header.subarray(0,32).toString('ascii').startsWith('HWP Document File'))throw Error('지원하지 않는 한글 문서예요.');
    if(header.readUInt32LE(36)&((1<<1)|(1<<2)|(1<<4)|(1<<8)|(1<<10)))throw Error('암호화되었거나 배포·보안 설정이 있는 HWP는 읽을 수 없어요.');
    const parsed=parse(input,{type:'buffer'}),parts=[];
    function visit(node,depth){if(!node||depth>50)return;if(Array.isArray(node)){for(const item of node)visit(item,depth+1);return}if(typeof node!=='object')return;if(Array.isArray(node.content)&&node.content.some(c=>c&&typeof c.type==='number'&&'value' in c)){const value=node.content.map(c=>typeof c.value==='string'?c.value:(c.type===0&&c.value===9?'\t':'')).join('').trim();if(value)parts.push(value);visit(node.controls,depth+1);return}if(Array.isArray(node.content))visit(node.content,depth+1);if(Array.isArray(node.items))visit(node.items,depth+1)}
    for(const section of parsed.sections||[])visit(section.content,0);text=parts.join('\n\n');
  }else if(format==='doc'||format==='docx'){
    const zip=input.length>=4&&input[0]===0x50&&input[1]===0x4b&&input[2]===0x03&&input[3]===0x04;
    const ole=input.length>=8&&input.subarray(0,8).equals(Buffer.from('d0cf11e0a1b11ae1','hex'));
    if((format==='docx'&&!zip)||(format==='doc'&&!ole))throw Error('Word 파일 형식이나 손상 여부를 확인해 주세요.');
    try{const doc=await new WordExtractor().extract(input);text=doc.getBody().replace(/\r\n?/g,'\n').replace(/\n/g,'\n\n').trim()}catch{throw Error('Word 파일을 읽지 못했어요. 암호 설정과 파일 형식을 확인해 주세요.')}
  }else throw Error('지원하지 않는 문서 형식이에요.');
  if(!text.trim())throw Error('읽을 수 있는 본문이 없어요. 이미지 문서는 OCR이 필요해요.');
  if(text.length>2_000_000)throw Error('추출된 텍스트가 너무 커요.');return text;
}
