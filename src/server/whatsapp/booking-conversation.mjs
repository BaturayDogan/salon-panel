import {randomInt} from 'node:crypto';
const normalized = text => (text ?? '').trim().toLocaleLowerCase('tr-TR');
const dayString = now => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
function parseDay(text, now) {
 const today=dayString(now);let day=text.trim();
 if(normalized(day)==='bugün')day=today;
 else if(normalized(day)==='yarın')day=new Date(Date.parse(today+'T12:00:00Z')+86400000).toISOString().slice(0,10);
 else if(/^\d{2}\.\d{2}\.\d{4}$/.test(day))day=day.split('.').reverse().join('-');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 const time=Date.parse(day+'T12:00:00Z'), first=Date.parse(today+'T12:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===day&&time>=first&&time<=first+30*86400000?day:null;
}
const money = price => new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(price/100);
const clock = iso => new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
const answer = (state, reply, submit = false) => ({state,reply,submit});
function menu(stage, items, state={}, page=0, prefix='') {
 page=Math.max(0,Math.min(Math.max(0,Math.ceil(items.length/8)-1),page));
 const start=page*8, visible=items.slice(start,start+8);
 return answer({...state,stage,page,choices:visible.map(x=>x.id)}, prefix+visible.map((x,i)=>`${i+1}. ${x.label}`).join('\n')+`\nSeçtiğiniz seçeneğin numarasını yazmanız yeterli.${page>0?' Önceki sayfa: ÖNCEKİ.':''}${start+8<items.length?' Sonraki sayfa: SONRAKİ.':''}\nBaşa dönmek için MENÜ yazabilirsiniz.`);
}
function pick(text, state, items, title) {
 if(['sonraki','önceki'].includes(text))return {response:menu(state.stage,items,state,Math.max(0,Math.min(Math.ceil(items.length/8)-1,(state.page??0)+(text==='sonraki'?1:-1))),title)};
 const index=/^[1-8]$/.test(text)?Number(text)-1:-1;
 const item=items.find(x=>x.id===state.choices?.[index]);
 return item?{item}:{response:menu(state.stage,items,state,state.page??0,'Seçiminizi bulamadım; liste güncellenmiş olabilir. Birlikte tekrar bakalım.\n'+title)};
}
// Pure conversation transition: no database writes and no network send.
// Context and catalog are supplied only by trusted, inbox-scoped server RPCs.
export async function advanceBookingConversation({state={},incoming,catalog,getSlots,now=Date.now(),code=()=>String(randomInt(100000,1000000))}) {
 const text=normalized(incoming.body);
 const services=(catalog?.services??[]).map(s=>({...s,label:`${s.name} · ${s.duration} dk · ${money(s.price)}`}));
 const start=()=>menu('service',services,{},0,'Merhaba, hoş geldiniz! ✂️ Randevu talebinizi birlikte hazırlayalım. Hangi hizmeti istersiniz?\n');
 if(text==='iptal')return answer({},'Tamam, bu taslağı kapattım. Önceden gönderdiğiniz talepler ve randevularınız olduğu gibi duruyor. Yeniden başlamak isterseniz RANDEVU yazabilirsiniz.');
 if(['insan','yetkili'].includes(text))return answer({stage:'handoff'},'Tabii, mesajınız işletmenin WhatsApp ekranında görünüyor. Acil bir konuysa telefonla ulaşmanız daha iyi olur. Randevu adımlarına dönmek isterseniz RANDEVU yazabilirsiniz.');
 if(state.stage==='handoff'&&!['randevu','menü'].includes(text))return answer(state,null);
 if(!services.length)return answer({},'Şu an buradan randevu talebi alabileceğimiz bir hizmet görünmüyor. Yardım almak için işletmeyle doğrudan iletişime geçebilirsiniz.');
 if(incoming.message_type!=='text')return answer(state,'Şimdilik yalnızca yazılı mesajlarla yardımcı olabiliyorum. Yanıtınızı yazar mısınız? Başlamak isterseniz RANDEVU yazmanız yeterli.');
 if(['menü','randevu'].includes(text)||!state.stage)return start();
 if(state.stage==='done')return answer(state,'Talebinizi zaten aldık 🙂 Son durumunu işletmeden gelen yanıttan takip edebilirsiniz. Yeni bir talep hazırlamak isterseniz RANDEVU yazın.');
 if(state.stage==='service') {
  const selection=pick(text,state,services,'Hangi hizmeti istersiniz?\n');if(selection.response)return selection.response;
  const service=selection.item;
  return menu('employee',service.employees.map(e=>({...e,label:e.name})),{service:{id:service.id,name:service.name,price:service.price,duration:service.duration}},0,'Peki, kiminle randevu almak istersiniz?\n');
 }
 const service=services.find(s=>s.id===state.service?.id);
 if(!service||service.name!==state.service.name||service.price!==state.service.price||service.duration!==state.service.duration)return menu('service',services,{},0,'Hizmetin bilgileri güncellenmiş. Güncel fiyat ve süreye birlikte tekrar bakalım; hangisini istersiniz?\n');
 if(state.stage==='employee') {
  const choice=pick(text,state,service.employees.map(e=>({...e,label:e.name})),'Kiminle randevu almak istersiniz?\n');if(choice.response)return choice.response;
  return answer({stage:'date',service:state.service,employee:{id:choice.item.id,name:choice.item.name}},'Hangi gün sizin için uygun? BUGÜN, YARIN ya da GG.AA.YYYY şeklinde bir tarih yazabilirsiniz. Önümüzdeki 30 gün için talep alabiliyoruz. Saatleri Türkiye saatine göre göstereceğim.');
 }
 if(!service.employees.some(e=>e.id===state.employee?.id&&e.name===state.employee?.name))return menu('employee',service.employees.map(e=>({...e,label:e.name})),{service:state.service},0,'Çalışan listesi güncellenmiş. Kiminle devam etmek istersiniz?\n');
 if(state.stage==='date') {
  const date=parseDay(incoming.body,now);
  if(!date)return answer(state,'Tarihi anlayamadım. BUGÜN, YARIN ya da GG.AA.YYYY şeklinde tekrar yazar mısınız? Bugünden başlayarak önümüzdeki 30 gün içinden bir gün seçebilirsiniz.');
  const slots=await getSlots({employee:state.employee.id,service:service.id,date});
  if(!slots.length)return answer(state,'O gün için boş saat görünmüyor. Başka bir güne bakalım mı? Yeni bir tarih yazabilirsiniz. Hizmeti veya çalışanı değiştirmek isterseniz MENÜ yazın.');
  return menu('slot',slots.map(s=>({id:s.start_at,label:clock(s.start_at)})),{service:state.service,employee:state.employee,date},0,'Şu saatler müsait görünüyor. Hangisi size uyar?\n');
 }
 if(state.stage==='slot') {
  const slots=await getSlots({employee:state.employee.id,service:service.id,date:state.date});
  if(!slots.length)return answer({stage:'date',service:state.service,employee:state.employee},'Biz konuşurken o günün boş saatleri dolmuş. Başka bir güne bakalım; hangi tarih size uyar?');
  const choice=pick(text,state,slots.map(s=>({id:s.start_at,label:clock(s.start_at)})),'Bu saatlerden hangisi size uyar?\n');if(choice.response)return choice.response;
  return answer({stage:'name',service:state.service,employee:state.employee,date:state.date,start_at:choice.item.id},'Talebi kimin adına hazırlayalım? Adınızı ve soyadınızı yazar mısınız? Bu bilgileri randevu talebinizle birlikte işletmeye ileteceğiz.');
 }
 if(state.stage==='name') {
  const name=(incoming.body??'').trim();
  if(name.length<2||name.length>100||Array.from(name).some(char=>char.charCodeAt(0)<32))return answer(state,'Adınızı ve soyadınızı tek satırda tekrar yazar mısınız? 2–100 karakter arasında olması gerekiyor.');
  const confirmation=code();
  return answer({...state,stage:'confirm',name,confirmation},`Teşekkürler! Göndermeden önce birlikte kontrol edelim:\n\n${service.name} · ${service.duration} dk · ${money(service.price)}\nÇalışan: ${state.employee.name}\n${state.date.split('-').reverse().join('.')} · ${clock(state.start_at)} (Türkiye saati)\nAd: ${name}\nHer şey doğruysa ONAY ${confirmation} yazmanız yeterli. Talebinizi işletmeye ileteceğiz; randevunuz işletme onayladıktan sonra kesinleşecek. Bir şeyi değiştirmek isterseniz MENÜ, bu taslaktan vazgeçmek isterseniz İPTAL yazabilirsiniz.`);
 }
 if(state.stage==='confirm') {
  if(text!==`onay ${state.confirmation}`)return answer(state,`Son bir adım kaldı 🙂 Talebinizi göndermem için ONAY ${state.confirmation} yazmanız gerekiyor. Değişiklik için MENÜ, bu taslaktan vazgeçmek için İPTAL yazabilirsiniz.`);
  const slots=await getSlots({employee:state.employee.id,service:service.id,date:state.date});
  if(!slots.some(s=>s.start_at===state.start_at))return answer({stage:'date',service:state.service,employee:state.employee},'Tam bu sırada seçtiğiniz saat dolmuş. Talebinizi henüz göndermedik. Başka bir güne bakalım; hangi tarih size uyar?');
  return answer({stage:'done'},null,true); // DB atomically creates request + acknowledgement outbox.
 }
 return start();
}
