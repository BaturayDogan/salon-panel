import Link from "next/link";
import {whatsappReadiness} from "@/server/whatsapp/readiness";
import {requireMembership} from "@/server/auth/session";
import {logout} from "@/server/auth/actions";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
export const dynamic = "force-dynamic";
export const metadata = {title: "WhatsApp"};
export default async function WhatsAppPage({params}: {params: Promise<{organizationId: string}>}) {
  const {organizationId} = await params;
  const {supabase,membership} = await requireMembership(organizationId);
  const owner = membership.role === "owner";
  const [channels,inbox] = owner ? await Promise.all([
    supabase.from("whatsapp_channels").select("id,organization_id,waba_id,phone_number_id,active").eq("organization_id", organizationId),
    supabase.from("whatsapp_inbox").select("id,sender,message_type,body,received_at").eq("organization_id", organizationId).order("received_at", {ascending: false}).order("id").limit(50),
  ]) : [{data: [],error: null}, {data: [],error: null}];
  const setup = [channels,inbox].some(result => result.error?.code === "PGRST205");
  if ([channels,inbox].some(result => result.error && result.error.code !== "PGRST205")) throw new Error("WhatsApp kayıtları okunamıyor.");
  const enabled = process.env.WHATSAPP_WEBHOOK_ENABLED === "true";
  const configured = (process.env.WHATSAPP_VERIFY_TOKEN?.length ?? 0) >= 32 && (process.env.META_APP_SECRET?.length ?? 0) >= 16 && !!process.env.SUPABASE_SECRET_KEY;
  const active = channels.data?.some(channel => channel.active);
  return <main id="main-content" className="workspace-page catalog-page">
    <header className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></header>
    <WorkspaceNav organizationId={organizationId} active="whatsapp"/>
    <div className="page-heading"><div><p className="eyebrow">WHATSAPP</p><h1>Gelen mesajlar</h1><p>İşletmenizin WhatsApp bağlantısı ve gelen mesajları.</p></div></div>
    {!owner ? <section className="card catalog-empty"><h2>Bu bölüm işletme sahibine açık.</h2></section> : <>
      <section className="card workspace-ready"><h2>{setup ? "Veritabanı kurulumu bekleniyor" : !enabled ? "WhatsApp bağlantısı henüz açılmadı" : !configured ? "Sunucu bağlantı ayarları bekleniyor" : !active ? "İşletme numarası eşleştirmesi bekleniyor" : "Mesaj alımı etkinleştirildi"}</h2><p>{setup ? "WhatsApp güncelleme dosyası uygulandıktan sonra test bağlantısını hazırlayabiliriz." : !enabled ? "Dükkânınıza ait Meta Business hesabı ve WhatsApp numarasıyla bağlantı kurulacak. Hesap hazır olana kadar paneli kullanmaya devam edebilirsiniz." : !configured ? "Gizli bağlantı bilgileri sunucuda tamamlandığında mesaj alımı açılabilir." : !active ? "Numaranın işletmeye ait olduğu doğrulandıktan sonra bağlantı kurulacak." : "Bağlantıyı doğrulamak için işletme numarasına gönderilen mesajın aşağıda göründüğünü kontrol edin."}</p><p>Bu aşama yalnızca gelen mesajları kaydeder. Otomatik yanıt, AI veya randevu oluşturma henüz açık değildir.</p></section>
      <section className="card customer-history-section"><h2>İşletmenize ait hesapla kurulum</h2>
        <ol>
          <li>Dükkân sahibi kendi Meta Business hesabı ve kullanacağı numarayla yetki verir.</li>
          <li>Numara doğru işletme ve şubeyle eşleştirilir; bağlantı bilgileri güvenli biçimde sunucuya eklenir.</li>
          <li>Mesaj alma ve gönderme testleri tamamlandıktan sonra özellikler açılır.</li>
        </ol>
        <p>Meta'nın hesabınız için istediği doğrulamalar ve uygulama izinleri ayrıca tamamlanmalıdır. Bu ekran henüz Meta hesabı bağlamaz; şifre veya erişim anahtarı girmeniz gerekmez.</p>
        {!setup && !!channels.data?.length && <ul>{channels.data.map(channel => <li key={channel.id}>Numara kimliği: {channel.phone_number_id} · {whatsappReadiness(channel).label}</li>)}</ul>}
        <p>Otomatik yanıt ve randevu asistanı kapalıdır. Bağlantı bilgilerinin hazır olması, mesajın teslim edildiğini göstermez.</p>
      </section>
      {!setup && <section className="card customer-history-section"><div className="catalog-list-heading"><h2>Son gelen mesajlar</h2><span>En fazla 50 kayıt</span></div>{inbox.data?.length ? <ul className="whatsapp-inbox">{inbox.data.map(message => <li key={message.id}><div><strong>+{message.sender}</strong><time dateTime={message.received_at}>{new Intl.DateTimeFormat("tr-TR", {dateStyle: "medium",timeStyle: "short",timeZone: "Europe/Istanbul"}).format(new Date(message.received_at))}</time></div><p>{message.message_type === "text" ? message.body : "Metin dışı mesaj alındı. İçerik bu aşamada görüntülenmiyor."}</p><small>Alındı · Yanıt gönderilmedi</small></li>)}</ul> : <div className="catalog-empty"><h3>Henüz mesaj alınmadı</h3><p>İşletmenize bağlanan numaradan gelen mesajlar burada görünecek.</p></div>}</section>}
      <p className="workspace-note">Bu ekran sayfa açıldığında güncellenir. Gösterilen saat, mesajın sisteme kaydedildiği İstanbul saatidir.</p>
    </>}
  </main>;
}
