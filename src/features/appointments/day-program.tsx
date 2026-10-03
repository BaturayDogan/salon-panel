"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { demoAppointments } from "./demo-data";

type Appointment = (typeof demoAppointments)[number];
type Filter = "all" | "upcoming" | "completed";

const statusClasses: Record<string, string> = {
  "Tamamlandı": "done",
  "Sıradaki": "upcoming",
  "Onaylandı": "confirmed",
  "İptal": "cancelled",
};

function Status({ status }: { status: string }) {
  return <span className={`status ${statusClasses[status]}`}><span />{status}</span>;
}

function Customer({ appointment }: { appointment: Appointment }) {
  return (
    <div className="customer-cell">
      <span className={`avatar ${appointment.tone}`} aria-hidden="true">{appointment.initials}</span>
      <div><strong>{appointment.name}</strong><small>{appointment.service}</small></div>
    </div>
  );
}

export function DayProgram() {
  const [filter, setFilter] = useState<Filter>("all");
  const [employee, setEmployee] = useState("all");
  const [query, setQuery] = useState("");
  const employeeId = useId();
  const searchId = useId();
  const appointments = demoAppointments.filter(appointment => {
    const matchesStatus = filter === "all"
      || (filter === "upcoming" && ["Sıradaki", "Onaylandı"].includes(appointment.status))
      || (filter === "completed" && appointment.status === "Tamamlandı");
    const matchesEmployee = employee === "all" || appointment.employee === employee;
    const matchesQuery = `${appointment.name} ${appointment.service}`
      .toLocaleLowerCase("tr-TR").includes(query.trim().toLocaleLowerCase("tr-TR"));
    return matchesStatus && matchesEmployee && matchesQuery;
  });
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "Tümü", count: demoAppointments.length },
    { value: "upcoming", label: "Yaklaşan", count: 3 },
    { value: "completed", label: "Tamamlanan", count: 2 },
  ];

  function clearFilters() {
    setFilter("all");
    setEmployee("all");
    setQuery("");
  }

  return (
    <section className="card day-program" id="day-program" aria-labelledby="program-title">
      <div className="card-heading">
        <div><p className="section-eyebrow">GÜNLÜK PROGRAM</p><h2 id="program-title">Bugünün akışı</h2></div>
        <span className="sample-date">3 Ekim <span>·</span> Cumartesi</span>
      </div>
      <div className="program-toolbar">
        <div className="filter-group" role="group" aria-label="Randevu durumu">
          {filters.map(item => (
            <button key={item.value} type="button" aria-pressed={filter === item.value}
              className={`filter-button ${filter === item.value ? "selected" : ""}`}
              onClick={() => setFilter(item.value)}>
              {item.label}<span>{item.count}</span>
            </button>
          ))}
        </div>
        <div className="program-inputs">
          <label className="search-control" htmlFor={searchId}>
            <Icon name="search" size={17} /><span className="sr-only">Müşteri veya hizmet ara</span>
            <input id={searchId} type="search" placeholder="Müşteri veya hizmet ara" value={query}
              onChange={event => setQuery(event.target.value)} autoComplete="off" />
          </label>
          <label className="employee-control" htmlFor={employeeId}>
            <span className="sr-only">Çalışana göre filtrele</span>
            <select id={employeeId} value={employee} onChange={event => setEmployee(event.target.value)}>
              <option value="all">Tüm çalışanlar</option><option value="Emre">Emre</option><option value="Mert">Mert</option>
            </select>
          </label>
        </div>
      </div>
      {appointments.length ? (
        <>
          <div className="desktop-program table-scroll">
            <table>
              <caption className="sr-only">3 Ekim 2026 için kurgusal randevular</caption>
              <thead><tr><th scope="col">Saat</th><th scope="col">Müşteri / Hizmet</th><th scope="col">Çalışan</th><th scope="col">Durum</th><th scope="col">Kaynak</th></tr></thead>
              <tbody>{appointments.map(appointment => (
                <tr key={appointment.time} className={appointment.status === "Sıradaki" ? "next-row" : ""}>
                  <td><strong className="time-text">{appointment.time}</strong><small>{appointment.end}</small></td>
                  <td><Customer appointment={appointment} /></td>
                  <td><span className="employee-name"><span className={`employee-dot ${appointment.employee === "Emre" ? "green-dot" : "purple-dot"}`} />{appointment.employee}</span></td>
                  <td><Status status={appointment.status} /></td>
                  <td><span className={`source ${appointment.source === "WhatsApp" ? "whatsapp" : ""}`}>{appointment.source === "WhatsApp" && <Icon name="message" size={14} />}{appointment.source}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <ul className="mobile-program" aria-label="Günlük randevular">
            {appointments.map(appointment => (
              <li className={`appointment-mobile ${appointment.status === "Sıradaki" ? "next-mobile" : ""}`} key={appointment.time}>
                <div className="mobile-time"><strong>{appointment.time}</strong><span>{appointment.end}</span><span className="time-track" /></div>
                <div className="mobile-appointment-body">
                  <div className="mobile-appointment-top"><strong>{appointment.name}</strong><Status status={appointment.status} /></div>
                  <p>{appointment.service}</p>
                  <div className="mobile-appointment-meta"><span><Icon name="person" size={14} />{appointment.employee}</span><span>{appointment.source === "WhatsApp" && <Icon name="message" size={14} />}{appointment.source}</span></div>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="search-empty"><Icon name="search" size={28} /><h3>Bu filtrelere uygun randevu yok.</h3><p>Başka bir isim arayabilir veya filtreleri temizleyebilirsiniz.</p><button className="button secondary" type="button" onClick={clearFilters}>Filtreleri temizle</button></div>
      )}
      <div className="table-footer"><span role="status" aria-live="polite">{appointments.length} / {demoAppointments.length} örnek randevu</span><span><span className="legend-dot" />Örnek veriler</span></div>
    </section>
  );
}
