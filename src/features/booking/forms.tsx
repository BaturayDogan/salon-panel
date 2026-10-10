"use client";
import {useActionState} from "react";
import {submitBooking, saveBookingPage, reviewBooking, type BookingState} from "./actions";

function Feedback({state}: {state: BookingState}) {
  return <>{state.error && <p className="form-error" role="alert">{state.error}</p>}{state.success && <p className="form-info" role="status">{state.success}</p>}</>;
}

export function BookingRequestForm({id, page, employee, service, date, price, duration, times}: {
  id: string; page: string; employee: string; service: string; date: string; price: number; duration: number; times: string[];
}) {
  const [state, action, pending] = useActionState(submitBooking, {} as BookingState);
  if (state.success) return <section className="card workspace-ready"><h2>Talebiniz alındı</h2><p role="status">{state.success}</p><p>Saat sizin için henüz ayrılmadı. Onay almadan işletmeye gitmeyin. 24 saat içinde yanıt alamazsanız işletmeyle iletişime geçin.</p></section>;
  return <form action={action} className="account-form catalog-form">
    {Object.entries({id, page, employee, service, date, price, duration}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value}/>)}
    <fieldset disabled={pending || !times.length} className="booking-fields">
      <legend className="eyebrow">SAAT VE İLETİŞİM</legend>
      <label>Uygun saat<select name="time" required defaultValue=""><option value="" disabled>Saat seçin</option>{times.map(time => <option key={time}>{time}</option>)}</select></label>
      <label>Adınız soyadınız<input name="name" autoComplete="name" minLength={2} maxLength={100} required/></label>
      <label>Telefonunuz<input name="phone" type="tel" autoComplete="tel" maxLength={40} placeholder="05xx xxx xx xx" required/></label>
      <div className="booking-trap" aria-hidden="true"><label>Web sitesi<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
      <label className="booking-consent"><input type="checkbox" name="consent" value="yes" required/><span>Bu talebin işletme onayından sonra kesinleşeceğini ve işletmenin bu numaradan benimle iletişime geçeceğini anladım.</span></label>
      <p className="workspace-note">Adınız ve telefonunuz randevu talebinizi değerlendirmesi için bu işletmeye iletilir. Telefon sahipliği bu formda doğrulanmaz. Ödeme alınmaz, otomatik SMS veya WhatsApp mesajı gönderilmez.</p>
      <Feedback state={state}/>
      <button className="button primary" disabled={pending || !times.length}>{pending ? "Talep gönderiliyor…" : "Randevu talebi gönder"}</button>
    </fieldset>
  </form>;
}

export function BookingPageForm({organizationId, locationId, enabled, version}: {organizationId: string; locationId: string; enabled: boolean; version: number}) {
  const [state, action, pending] = useActionState(saveBookingPage, {} as BookingState);
  return <form action={action} className="account-form">
    <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="location_id" value={locationId}/><input type="hidden" name="version" value={version}/>
    {!enabled && <input type="hidden" name="enabled" value="yes"/>}
    {!enabled && <label className="booking-consent"><input type="checkbox" name="publish_consent" value="yes" required/><span>İşletme/şube adı, aktif hizmet fiyatları ve süreleri, atanmış çalışan adları ve uygun saatlerin bu bağlantıda herkese açık olmasını onaylıyorum.</span></label>}
    <Feedback state={state}/><button className="button secondary" disabled={pending}>{pending ? "Kaydediliyor…" : enabled ? "Bağlantıyı kapat" : "Talep bağlantısını aç"}</button>
  </form>;
}

export function BookingReviewForm({organizationId, id, expired, whatsapp = false}: {organizationId: string; id: string; expired: boolean; whatsapp?: boolean}) {
  const [state, action, pending] = useActionState(reviewBooking, {} as BookingState);
  return <form action={action} className="account-form">
    <input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="id" value={id}/>
    {!expired && !whatsapp && <label className="booking-consent"><input type="checkbox" name="contact_confirmed" value="yes"/><span>Müşteriyle iletişime geçip kimliğini, hizmeti ve saati teyit ettim.</span></label>}
    <Feedback state={state}/><div className="booking-buttons">
      {!expired && <button className="button primary" name="decision" value="approve" disabled={pending}>Onayla ve takvime ekle</button>}
      <button className="button secondary" name="decision" value="reject" disabled={pending}>Talebi reddet</button>
    </div>
  </form>;
}
