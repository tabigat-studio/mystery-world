// Серверная фильтрация текстов игроков (обращения администрации, жалобы): мат, порно/сексуальный контент, оскорбления, угрозы, ссылки.
// Это защита от очевидного мусора, а не полная модерация: сомнительное по-прежнему видит персонал.
const OWN=/tabigatstudio@gmail\.com/gi;
const LEET={'0':'о','1':'и','3':'е','4':'а','6':'б','@':'а','$':'с','€':'е','ё':'е','a':'а','e':'е','o':'о','p':'р','c':'с','x':'х','y':'у','k':'к','h':'н','b':'в','m':'м','t':'т'};
const LAT={a:'a',0:'o',1:'i',3:'e',4:'a',5:'s','@':'a','$':'s','!':'i'};
function lowers(t){return String(t).toLowerCase().replace(/ё/g,'е')}
function squash(t){ // убираем разделители между одиночными буквами: «х у й», «п.и.з.д.а», «f*u*c*k»
 return t.replace(/(?<=[\p{L}])[\s.\-_*+|\\/,~`'"]+(?=[\p{L}])/gu,m=>m.length<=2?'':m)}
function cyr(t){return t.replace(/[a-z0-9@$€]/g,c=>LEET[c]||c)}
function lat(t){return t.replace(/[0-9@$!]/g,c=>LAT[c]||c)}
const RU=/(^|[^а-яa-z])(ху[йяеиюё]|хуев|хуит|пизд|пезд|еб[аеиоуыюя]|ебл|ебн|ебу|заеб|наеб|поеб|уеб|бляд|блят|блеат|сука|суки|сучк|сучар|мудак|мудил|мудозвон|гандон|гондон|пидор|пидар|педик|залуп|шлюх|долбоеб|долбаеб|дрочи|дроч|выебыв|ублюд|чмо\b|мразь|мрази|говнюк|дерьм|пошел на|иди на х|порно|порн|хентай|голые|голая|интим|эротик|минет|сперм|членосос|трахн|трахат|шалав|проститу|сдохни|убью|убьем|зарежу|прирежу|изнасил|педофил|нацист|жид\b|хохл|негр\b|ниггер|черножоп)/;
const EN=/\b(fuck|fck|fuk|shit|bitch|cunt|asshole|dickhead|dick\b|pussy|cock\b|porn|pornhub|xvideos|xnxx|xhamster|onlyfans|nude|nudes|nsfw|slut|whore|rape|rapist|nigg|fagg|faggot|retard|cum\b|blowjob|handjob|hentai|sexcam|sex\b|kill you|kys|pedo|paedo)/;
const DE=/\b(scheiss|scheiß|fick|fotze|hurensohn|arschloch|wichser|schwuchtel|nutte|vergewalt|titten|pimmel)/;
const ITFR=/\b(cazzo|vaffanculo|puttana|stronzo|troia|figa\b|putain|connard|connasse|salope|enculé|encule|nique|bite\b|pute\b)/;
const URL=/(https?:\/\/|ftp:\/\/|www\.|magnet:|data:[a-z]+\/|\b[a-z0-9-]{2,}\.(com|net|org|ru|xxx|porn|sex|adult|tv|me|io|ly|to|cc|xyz|top|club|site|online|link|gg|su|ua|de|it|fr|by|kz|info|biz|pw|ws|vip|live|cam|tube|fun)\b|t\.me\/|@[a-z0-9_]{4,}\b.*telegram|bit\.ly|tinyurl)/i;
/** null — текст допустим; иначе причина: 'link' | 'abuse' | 'blob' */
export function badText(raw){
 const t0=String(raw||'').replace(OWN,' ');if(!t0.trim())return null;
 if(/[^\s]{70,}/.test(t0)||/[A-Za-z0-9+/]{40,}={0,2}/.test(t0))return 'blob';
 const t1=lowers(t0);if(URL.test(t1))return 'link';
 const variants=new Set([t1,squash(t1),cyr(t1),cyr(squash(t1)),lat(t1),lat(squash(t1))]);
 for(const v of variants){if(RU.test(v)||EN.test(v)||DE.test(v)||ITFR.test(v))return 'abuse'}
 return null}
