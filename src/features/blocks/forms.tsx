"use client";
import Link from 'next/link';
import {useActionState,useState} from 'react';
import {saveBlock,issueLink,acceptLink,type BlockState} from './actions';
import {BLOCK_REASONS,istanbulNowParts} from './validation.mjs';
import {timeText} from '../hours/validation.mjs';
export type TimeBlock={id:string;on_date:string;start_minute:number;end_minute:number;reason:string;active:boolean;version:number};
export function BlockForm({org,location,employee,newId,item,date,returnUrl}:{org:string;location:string;employee:string;newId:string;item?:TimeBlock;date:string;returnUrl:string}){
 const [state,action,pending]=useActionState(saveBlock,{} as BlockState);
 const [day,setDay]=useState(item?.on_date??date),[start,setStart]=useState(item?timeText(item.start_minute):''),[end,setEnd]=useState(item?timeText(item.end_minute):'');
 const [quickError,setQuickError]=useState('');
 function quick(minutes:number){const now=istanbulNowParts();if(now.minute+minutes>1439){setQuickError('Bu süre gece yarısını geçiyor. İki gün için ayrı blok oluşturun.');return;}setDay(now.date);setStart(timeText(now.minute));setEnd(timeText(now.minute+minutes));setQuickError('');}
 return <form action={action} className="account-form catalog-form"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="location_id" value={location}/><input type="hidden" name="employee_id" value={employee}/><input type="hidden" name="id" value={item?.id??newId}/><input type="hidden" name="version" value={item?.version??0}/>
 {!item&&<div className="block-quick"><span>Şu andan başlayarak doldur</span><div>{[15,30,60].map(n=><button type="button" className="button secondary" key={n} disabled={pending} onClick={()=>quick(n)}>{n} dk</button>)}</div><small>Ardından “Zamanı kapat” ile kaydedin.</small></div>}
 <label>Tarih<input type="date" name="on_date" required min="2000-01-01" max="2100-12-31" value={day} onChange={e=>setDay(e.target.value)}/></label>
 <div className="catalog-fields"><label>Başlangıç<input type="time" name="start" step={60} required value={start} onChange={e=>setStart(e.target.value)}/></label><label>Bitiş<input type="time" name="end" step={60} required value={end} onChange={e=>setEnd(e.target.value)}/></label></div>
 <label>Kategori<select name="reason" defaultValue={item?.reason??'meal'}>{Object.entries(BLOCK_REASONS).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
 <label>Durum<select name="active" defaultValue={String(item?.active??true)}><option value="true">Zaman kapalı</option><option value="false">İptal edildi / açık</option></select></label>
 <p className="form-info">Müşteri randevusu oluşturmaz. Hasılata, hizmet adedine veya müşteri sayısına eklenmez.</p>
 {(state.error||quickError)&&<p className="form-error" role="alert">{state.error||quickError}</p>}
 <button className="button primary" disabled={pending}>{pending?'Kaydediliyor…':item?'Değişiklikleri kaydet':'Zamanı kapat'}</button>{item&&<Link className="catalog-cancel" href={returnUrl}>Düzenlemeyi iptal et</Link>}</form>;
}
export function LinkCodeForm({org,employee}:{org:string;employee:string}){
 const [state,action,pending]=useActionState(issueLink,{} as BlockState);
 return <form action={action} className="account-form"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="employee_id" value={employee}/><p className="workspace-note">Kod, giriş yapan hesabı bu çalışana bağlar. Şubesindeki kayıtları görüntüleyebilir ve kendi zaman bloklarını yönetebilir. Yalnızca ilgili çalışanla paylaşın.</p>{state.code&&<div className="block-code" role="status"><label>Tek kullanımlık kod<input readOnly value={state.code} onFocus={e=>e.target.select()}/></label><small>30 dakika geçerli. Yeni kod önceki kullanılmamış kodu geçersiz kılar. Çalışan, kendi hesabıyla giriş yaptıktan sonra <Link href="/team/join">Ekibe katıl</Link> sayfasına bu kodu yapıştırmalı.</small></div>}{state.error&&<p className="form-error" role="alert">{state.error}</p>}<button className="button secondary" disabled={pending}>{pending?'Oluşturuluyor…':'Bağlantı kodu oluştur'}</button></form>;
}
export function JoinTeamForm(){const[state,action,pending]=useActionState(acceptLink,{} as BlockState);return <form action={action} className="account-form"><label>İşletme sahibinin verdiği kod<input name="code" required minLength={64} maxLength={64} autoComplete="off" spellCheck={false}/></label><p className="form-info">Bu hesabınız çalışan profilinize bağlanacak. Kendi zaman bloklarınızı yönetebileceksiniz.</p>{state.error&&<p className="form-error" role="alert">{state.error}</p>}<button className="button primary" disabled={pending}>{pending?'Bağlanıyor…':'Çalışan hesabımı bağla'}</button></form>;}
