import {validDateRange,timeMinutes} from '../hours/validation.mjs';
export const BLOCK_REASONS={meal:'Yemek molası',emergency:'Acil durum',personal:'Kişisel zaman',other:'Diğer'};
export function parseBlock(date,start,end,reason){
 const a=timeMinutes(start),b=timeMinutes(end);
 if(!validDateRange(date,date)||a<0||b<=a||!Object.hasOwn(BLOCK_REASONS,reason))return null;
 return {date,start:a,end:b,reason};
}
export function istanbulNowParts(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const get=k=>parts.find(p=>p.type===k)?.value??'';
 return {date:`${get('year')}-${get('month')}-${get('day')}`,minute:Number(get('hour'))*60+Number(get('minute'))};
}
