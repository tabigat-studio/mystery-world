// Запустите один раз:  node gen-vapid.mjs
// 1) Открытый ключ вставьте в wrangler.toml → VAPID_PUBLIC
// 2) Закрытый: npx wrangler secret put VAPID_PRIVATE  (вставьте JSON одной строкой)
const {subtle}=globalThis.crypto;const k=await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']);
const pub=new Uint8Array(await subtle.exportKey('raw',k.publicKey)),jwk=await subtle.exportKey('jwk',k.privateKey);
console.log('VAPID_PUBLIC =',Buffer.from(pub).toString('base64url'));console.log('\nVAPID_PRIVATE (секрет, никому не показывать):\n'+JSON.stringify(jwk));
