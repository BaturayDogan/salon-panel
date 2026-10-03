import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { DayProgram } from "@/features/appointments/day-program";

export const metadata = { title: "Genel bakış" };

export default function Dashboard() {
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">STUDIO 34 · GÜNLÜK ÖZET</p>
          <h1>Gününüz, kontrolünüzde<span>.</span></h1>
          <p>3 yaklaşan randevu. Ekibinizin programı bir bakışta.</p>
        </div>
        <div className="heading-actions">
          <span className="date-chip"><Icon name="calendar" size={18} />3 Ekim 2026</span>
          <button className="button primary" disabled aria-describedby="demo-notice"><Icon name="plus" size={18} />Yeni randevu</button>
        </div>
      </div>

      <div className="demo-notice" id="demo-notice">
        <span className="demo-label">ÖNİZLEME</span>
        <p>Örnek bir günü keşfedin. Gerçek müşteri verisi kullanılmaz; randevu kaydı henüz açık değil.</p>
      </div>

      <div className="overview-grid">
        <section className="next-card" aria-labelledby="next-title">
          <div className="next-top"><span className="next-label"><span />SIRADAKİ MÜŞTERİ</span><span className="hero-date">Örnek program</span></div>
          <div className="next-main">
            <div><h2 id="next-title">Ege Kaya</h2><p>Saç kesimi <span>·</span> 30 dakika</p></div>
            <div className="hero-time"><strong>11:30</strong><span>12:00’ye kadar</span></div>
          </div>
          <div className="next-bottom">
            <span className="hero-employee"><span className="mini-avatar">E</span><span>Emre ile</span></span>
            <a href="#day-program" className="hero-link">Günün programı <Icon name="arrow" size={18} /></a>
          </div>
        </section>
        <section className="stats-grid" aria-label="Örnek günlük istatistikler">
          <Stat label="Bugünkü randevular" value="6" detail="3 yaklaşan · 1 iptal" icon="calendar" />
          <Stat label="Tamamlanan" value="2" detail="5 aktif randevudan" icon="check" />
          <Stat label="Günlük tahsilat" value="₺1.100" detail="2 örnek tahsilat" icon="chart" />
          <Stat label="Aylık tahsilat" value="₺3.450" detail="Ekim ayı · örnek toplam" icon="chart" />
        </section>
      </div>

      <div className="dashboard-grid">
        <div className="primary-column"><DayProgram /></div>
        <aside className="secondary-column" aria-label="Müsaitlik ve günlük durum">
          <section className="card availability">
            <div className="card-heading"><div><p className="section-eyebrow">EKİBİN PROGRAMI</p><h2>Müsait saatler</h2></div><span className="subtle-icon"><Icon name="clock" /></span></div>
            <p className="availability-description">Saç kesimi için 30 dakikalık örnek aralıklar.</p>
            <EmployeeSlots name="Emre" tone="sage" times={["12:00", "14:00", "15:30"]} />
            <EmployeeSlots name="Mert" tone="lilac" times={["13:00", "14:00", "16:00"]} />
            <Link className="wide-link" href="/demo/calendar">Takvime git <Icon name="arrow" size={17} /></Link>
          </section>

          <section className="card day-summary" aria-labelledby="day-summary-title">
            <div className="summary-heading"><h2 id="day-summary-title">Günün ilerleyişi</h2><span>2 <span>/ 5</span></span></div>
            <div className="day-progress" role="progressbar" aria-label="İptal edilmeyen örnek randevuların tamamlanma oranı" aria-valuenow={2} aria-valuemin={0} aria-valuemax={5} aria-valuetext="5 randevunun 2 tanesi tamamlandı"><span /></div>
            <p><span className="legend-dot" />2 tamamlandı<span className="progress-remaining">3 yaklaşan</span></p>
            <div className="cancel-summary"><Icon name="calendar" size={16} /><span>1 iptal · ilgili saat yeniden müsait</span></div>
          </section>

          <section className="assistant-card">
            <div className="assistant-top"><span className="assistant-icon"><Icon name="message" size={22} /></span><span className="soon-pill">Yakında</span></div>
            <h2>Bir mesajla, bir randevu.</h2>
            <p>WhatsApp asistanınız müşterileri karşılasın. Siz işinize odaklanın.</p>
            <Link className="text-link" href="/demo/settings">Asistanı keşfet <Icon name="arrow" size={16} /></Link>
            <span className="assistant-status">WhatsApp henüz bağlı değil</span>
          </section>
        </aside>
      </div>
    </>
  );
}

function Stat({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: "calendar" | "check" | "chart" }) {
  return (
    <article className="stat-card">
      <div className="stat-top"><span>{label}</span><Icon name={icon} size={18} /></div>
      <strong className="stat-value">{value}</strong><p>{detail}</p>
    </article>
  );
}

function EmployeeSlots({ name, tone, times }: { name: string; tone: string; times: string[] }) {
  return (
    <div className="employee-slots">
      <div><span className={`mini-avatar ${tone}`} aria-hidden="true">{name[0]}</span><strong>{name}</strong><span className="slots-count">3 seçenek</span></div>
      <ul className="slots" aria-label={`${name} için örnek müsait saatler`}>{times.map(time => <li key={time}>{time}</li>)}</ul>
    </div>
  );
}
