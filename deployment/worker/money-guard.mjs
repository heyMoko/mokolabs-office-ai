// Recognize won amounts written with digits and Korean units.
export function amounts(text) {
  const result=[];
  for (const match of String(text).matchAll(/\d[\d,]*(?:\.\d+)?(?:\s*[억만천]\s*(?:\d[\d,]*(?:\.\d+)?)?)*\s*원/g)) {
    const raw=match[0].replace(/[,\s원]/g,'');
    let total=0, number='';
    for(const char of raw){
      if('억만천'.includes(char)){
        total+=(number?Number(number):1)*({억:100000000,만:10000,천:1000}[char]);number='';
      }else number+=char;
    }
    total+=Number(number||0);
    if(Number.isSafeInteger(total))result.push({value:total,raw:match[0],index:match.index});
  }
  return result;
}

export function guardMoneyAnswer(question,sources,answer) {
  if(typeof answer!=='string')return answer;
  const query=amounts(question);
  const allowed=new Set([...query,...sources.flatMap(s=>amounts(s.text))].map(a=>a.value));
  const output=amounts(answer);
  // Calculate an explicitly requested discount from the user's amount.
  if(query.length===1 && /할인/.test(question) && /제안\s*금액|할인\s*후|얼마/.test(question)){
    const rates=[...question.matchAll(/(\d+(?:\.\d+)?)\s*%/g)];
    if(rates.length===1){
      const rate=Number(rates[0][1]);
      if(rate>=0&&rate<=100){
        const expected=Math.round(query[0].value*(100-rate)/100);
        const rules= sources.filter(s=>/할인/.test(s.text));
        if(!rules.length)return '할인 승인 기준을 확인하지 못했어요. 원문을 확인해 주세요.';
        const verified=output.some(a=>a.value===expected);
        if(!verified)return '할인 금액 표기를 검증하지 못했어요. 계산 금액과 승인 기준을 원문에서 확인해 주세요.';
        allowed.add(expected);
      }
    }
  }
  const inconsistent=output.some(a=>!allowed.has(a.value)) ||
    output.some((a,i)=>i>0 && /^\s*\(\s*$/.test(answer.slice(output[i-1].index+output[i-1].raw.length,a.index)) && output[i-1].value!==a.value);
  // Apply the explicit three-tier purchase rule only when the source has this exact structure.
  if(query.length===1 && /발주/.test(question) && /승인/.test(question)){
    const matches=[];
    for(let i=0;i<sources.length;i++){
      const rule=sources[i].text.match(/VAT\s*제외 총 발주금액이\s*([\d,]+)원 이하이면\s*([^。.!?]+?)이 승인합니다\.\s*([\d,]+)원을 초과하고\s*([\d,]+)원 이하이면\s*([^。.!?]+?)이 승인합니다\.\s*([\d,]+)원을 초과하면\s*([^。.!?]+?)의 승인이 필요합니다\./);
      if(!rule)continue;
      const low=Number(rule[1].replaceAll(',','')),high=Number(rule[4].replaceAll(',','')),upper=Number(rule[6].replaceAll(',',''));
      if(!(low<high&&high===upper&&Number(rule[3].replaceAll(',',''))===low))continue;
      const value=query[0].value, approvers=value<=low?rule[2]:value<=high?rule[5]:rule[7];
      matches.push({value,approvers,index:i});
    }
    if(matches.length && new Set(matches.map(m=>m.approvers)).size===1){
      const {value,approvers,index}=matches[0];
      return 'VAT 제외 발주금액 '+value.toLocaleString('ko-KR')+'원의 승인 담당자는 '+approvers+'입니다. [자료 '+(index+1)+']';
    }
    return '발주 승인 기준을 자동으로 확인하지 못했어요. VAT 제외 금액과 원문 승인 규정을 확인해 주세요.';
  }
  if(inconsistent)return '금액 표기를 검증하지 못해 답변을 보류했어요. 원문에서 금액과 승인 기준을 확인해 주세요.';
  return answer;
}
