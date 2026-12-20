// Transactional 2FA email. Provider credentials are Cloudflare Worker Secrets only.
import {hooks} from './devhooks.js';
export class MailError extends Error{constructor(code){super(code);this.code=code}}
const TEXT={ru:c=>'Код входа Mystery World: '+c+'\nДействует 5 минут. Никому его не сообщайте. Если это были не вы — смените пароль.',
 en:c=>'Mystery World sign-in code: '+c+'\nValid for 5 minutes. Do not share it. If this wasn\'t you, change your password.'};
const sender=raw=>{const s=String(raw||'').trim(),m=s.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/);return m?{Name:m[1].replace(/^"|"$/g,''),Email:m[2]}:{Name:'Mystery World',Email:s}};
export async function sendCode(env,to,code,lang='ru'){
 if(hooks.mailCapture){await env.DB.prepare('INSERT OR REPLACE INTO rate(k,n,reset) VALUES(?,?,?)').bind('devmail:'+String(to).toLowerCase(),Number(code),Date.now()+600000).run();return{captured:true}}
 return sendMail(env,to,lang==='ru'?'Код входа Mystery World':'Mystery World sign-in code',(TEXT[lang]||TEXT.en)(code))}
/** общая отправка (поддержка и коды): тот же провайдер, тот же подтверждённый MAIL_FROM; результат проверяется */
export async function sendMail(env,to,subject,text){
 if(hooks.mailCapture)return{captured:true};
 if(!env.MAIL_FROM)throw new MailError('mail_not_configured');
 const provider=String(env.MAIL_PROVIDER||((env.mailjet_api_key&&env.mailjet_secret_key)||(env.MAILJET_API_KEY&&env.MAILJET_SECRET_KEY)?'mailjet':'resend')).toLowerCase();
 let url,headers,payload;
 if(provider==='mailjet'){
  const apiKey=env.mailjet_api_key||env.MAILJET_API_KEY,secretKey=env.mailjet_secret_key||env.MAILJET_SECRET_KEY;
  if(!apiKey||!secretKey)throw new MailError('mail_not_configured');
  const from=sender(env.MAIL_FROM);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from.Email))throw new MailError('mail_not_configured');
  url='https://api.mailjet.com/v3.1/send';
  headers={'authorization':'Basic '+btoa(String(apiKey)+':'+String(secretKey)),'content-type':'application/json'};
  payload={Messages:[{From:from,To:[{Email:to}],Subject:subject,TextPart:text}]};
 }else if(provider==='resend'){
  if(!env.RESEND_API_KEY)throw new MailError('mail_not_configured');
  const from=String(env.MAIL_FROM),dom=(from.match(/@([^>\s]+)>?\s*$/)||[])[1]||'';
  if(/(^|\.)resend\.dev$/i.test(dom)&&!(env.MAIL_TEST_MODE==='1'&&env.RESEND_ACCOUNT_EMAIL&&String(to).toLowerCase()===String(env.RESEND_ACCOUNT_EMAIL).toLowerCase()))throw new MailError('mail_domain_not_verified');
  url='https://api.resend.com/emails';
  headers={'authorization':'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'};
  payload={from,to:[to],subject,text};
 }else throw new MailError('mail_not_configured');
 const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),8000);
 let res;try{res=await fetch(url,{method:'POST',signal:ac.signal,headers,body:JSON.stringify(payload)})}
 catch{throw new MailError('mail_failed')}finally{clearTimeout(tm)}
 let data={};
 if(res.ok){
  if(provider==='resend')return{sent:true};
  try{data=await res.json()}catch{throw new MailError('mail_failed')}
  if(data&&Array.isArray(data.Messages)&&data.Messages[0]&&data.Messages[0].Status==='success')return{sent:true};
  const body=JSON.stringify(data).toLowerCase();
  if(/sender|domain|verif|email|from/.test(body))throw new MailError('mail_domain_not_verified');
  throw new MailError('mail_failed');
 }
 try{data=await res.json()}catch{}
 if(res.status===429)throw new MailError('mail_rate');
 const msg=JSON.stringify(data).toLowerCase();
 if((res.status===400||res.status===401||res.status===403||res.status===422)&&/sender|domain|verif|email|from|authentication|api key|unauthor/.test(msg))throw new MailError('mail_domain_not_verified');
 throw new MailError('mail_failed');
}