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
