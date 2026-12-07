// Supabase Auth invite sender, kept separate from account provisioning.
// The caller must create/validate a corresponding Office AI profile before invoking.
// Delivery is intentionally disabled unless a verified callback is configured.
export async function sendInvite({baseUrl,serviceKey,redirectUrl,recipient,enabled,send=fetch}) {
  if(enabled!==true)return {ok:false,code:'invites_disabled'};
  let url,redirect;try{url=new URL(baseUrl);redirect=new URL(redirectUrl)}catch{return {ok:false,code:'invalid_config'}}
  if(url.protocol!=='https:'||redirect.protocol!=='https:'||redirect.username||redirect.password||redirect.hash||redirect.search||redirect.pathname!=='/auth/callback')return {ok:false,code:'invalid_config'};
  if(typeof serviceKey!=='string'||!serviceKey||typeof recipient!=='string'||recipient.length>254||!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(recipient))return {ok:false,code:'invalid_input'};
  try {
    const endpoint=new URL('/auth/v1/invite',url);endpoint.searchParams.set('redirect_to',redirect.href);
    const response=await send(endpoint,{method:'POST',headers:{apikey:serviceKey,authorization:`Bearer ${serviceKey}`,'content-type':'application/json'},body:JSON.stringify({email:recipient.trim().toLowerCase()}),signal:AbortSignal.timeout(15000)});
    if(response.ok)return {ok:true};
    let body;try{body=await response.json()}catch{}
    if(response.status===429)return {ok:false,code:'rate_limited'};
    if(body?.code==='email_address_not_authorized')return {ok:false,code:'recipient_not_authorized'};
    return {ok:false,code:'delivery_failed'};
  } catch {return {ok:false,code:'service_unavailable'}}
}

const emailPattern=/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export async function sendBrevoInvite({apiKey,senderEmail,senderName='MokoLabs',recipient,name,actionLink,baseUrl,actionType='invite',send=fetch}) {
  if(typeof apiKey!=='string'||!apiKey||typeof senderEmail!=='string'||!emailPattern.test(senderEmail)||typeof recipient!=='string'||recipient.length>254||!emailPattern.test(recipient)||typeof actionLink!=='string')return {ok:false,code:'invalid_config'};
  let origin,link;try{origin=new URL(baseUrl);link=new URL(actionLink)}catch{return {ok:false,code:'invalid_config'}}
  if(origin.protocol!=='https:'||link.protocol!=='https:'||link.origin!==origin.origin||link.pathname!=='/auth/v1/verify')return {ok:false,code:'invalid_link'};
  const isRecovery=actionType==='recovery',safeName=String(name||'직원').slice(0,40),greeting=escapeHtml(safeName),safeLink=escapeHtml(actionLink),title=isRecovery?'비밀번호 재설정':'계정 초대',description=isRecovery?'비밀번호 재설정 요청을 받았어요. 아래 링크에서 새 비밀번호를 설정해 주세요.':'MokoLabs Office AI에 초대되었어요. 아래 링크에서 계정의 비밀번호를 설정해 주세요.',linkNote=isRecovery?'요청한 적이 없다면 이 메일을 무시하고 관리자에게 문의해 주세요.':'초대 링크가 만료되었거나 본인이 요청한 초대가 아니라면 회사 관리자에게 문의해 주세요.';
  const textContent=`${safeName}님, ${description}\n\n${actionLink}\n\n${linkNote}`;
  const htmlContent=`<!doctype html><html lang="ko"><body style="margin:0;background:#f5f7f2;font-family:Arial,sans-serif;color:#263b2d"><main style="max-width:560px;margin:32px auto;padding:32px;background:#fff;border:1px solid #e4eadf;border-radius:18px"><p style="font-size:12px;letter-spacing:.12em;color:#71846e">MOKOLABS · OFFICE AI</p><h1 style="font-size:22px">${title}</h1><p>${greeting}님, ${escapeHtml(description)}</p><p style="margin:28px 0"><a href="${safeLink}" style="display:inline-block;padding:13px 20px;border-radius:10px;background:#3f5d45;color:#fff;text-decoration:none">비밀번호 설정하기</a></p><p style="font-size:12px;line-height:1.7;color:#71806e">${escapeHtml(linkNote)}</p></main></body></html>`;
  try {
    const response=await send('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':apiKey,accept:'application/json','content-type':'application/json'},body:JSON.stringify({sender:{email:senderEmail.trim().toLowerCase(),name:String(senderName||'MokoLabs').slice(0,70)},to:[{email:recipient.trim().toLowerCase(),name:safeName}],subject:'MokoLabs Office AI '+title,htmlContent,textContent}),signal:AbortSignal.timeout(15000)});
    if(response.ok)return {ok:true};
    if(response.status===401||response.status===403)return {ok:false,code:'sender_not_ready'};
    if(response.status===429)return {ok:false,code:'rate_limited'};
    return {ok:false,code:'delivery_failed'};
  }catch{return {ok:false,code:'service_unavailable'}}
}
