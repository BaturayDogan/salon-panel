export const PAYMENT_METHODS={cash:'Nakit',card:'Kart',other:'Diğer'};
export const APPOINTMENT_STATUSES={confirmed:'Onaylı',cancelled:'İptal',completed:'Tamamlandı',no_show:'Gelmedi'};
export function monthBounds(date){
 const from=date.slice(0,7)+'-01';
 const through=new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),0)).toISOString().slice(0,10);
 return {from,through};
}
export function money(kurus){
 if(!Number.isSafeInteger(kurus)||kurus<0)throw new Error('Geçersiz tutar');
 return new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(kurus/100);
}
export function validRevenueReport(value){
 const amount=n=>Number.isSafeInteger(n)&&n>=0;
 return !!value&&amount(value.total_kurus)&&amount(value.count)&&['methods','employees','services'].every(k=>Array.isArray(value[k])&&value[k].every(x=>typeof x.name==='string'&&amount(x.total_kurus)&&amount(x.count)));
}
