// Отправка кодов 2FA через Resend. Ключ — ТОЛЬКО из Cloudflare Secrets (env.RESEND_API_KEY). Код нигде не логируется.
import {hooks} from './devhooks.js';
export class MailError extends Error{constructor(code){super(code);this.code=code}}
const TEXT={ru:c=>`Код входа Mystery World: ${c}\nДействует 5 минут. Никому его не сообщайте. Если это были не вы — смените пароль.`,
 en:c=>`Mystery World sign-in code: ${c}\nValid for 5 minutes. Do not share it. If this wasn't you, change your password.`};
export async function sendCode(env,to,code,lang='ru'){
 // Только для локальных тестов: флаг hooks.mailCapture включает только src/dev_entry.js; код складывается в таблицу rate, письмо НЕ отправляется
 if(hooks.mailCapture){await env.DB.prepare('INSERT OR REPLACE INTO rate(k,n,reset) VALUES(?,?,?)').bind('devmail:'+String(to).toLowerCase(),Number(code),Date.now()+600000).run();return{captured:true}}
 if(!env.RESEND_API_KEY||!env.MAIL_FROM)throw new MailError('mail_not_configured');
 const from=String(env.MAIL_FROM),dom=(from.match(/@([^>\s]+)>?\s*$/)||[])[1]||'';
 // тестовый домен resend.dev шлёт только на адрес владельца аккаунта Resend: используем строго в этом режиме
 if(/(^|\.)resend\.dev$/i.test(dom)&&!(env.MAIL_TEST_MODE==='1'&&env.RESEND_ACCOUNT_EMAIL&&String(to).toLowerCase()===String(env.RESEND_ACCOUNT_EMAIL).toLowerCase()))throw new MailError('mail_domain_not_verified');
 const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),8000);
 let res;try{res=await fetch('https://api.resend.com/emails',{method:'POST',signal:ac.signal,headers:{'authorization':'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},
  body:JSON.stringify({from,to:[to],subject:lang==='ru'?'Код входа Mystery World':'Mystery World sign-in code',text:(TEXT[lang]||TEXT.en)(code)})})}
 catch{throw new MailError('mail_failed')}finally{clearTimeout(tm)}
 if(res.ok)return{sent:true};
 let m='';try{m=String((await res.json()).message||'')}catch{}
 if(res.status===429)throw new MailError('mail_rate');
 if((res.status===403||res.status===422)&&/domain|verif|testing emails/i.test(m))throw new MailError('mail_domain_not_verified');
 throw new MailError('mail_failed')}
