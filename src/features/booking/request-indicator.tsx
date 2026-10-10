"use client";
import {useEffect, useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";

export function useBookingRequestSummary({organizationId, active}: {organizationId: string; active: boolean}) {
  const router = useRouter();
  const [summary, setSummary] = useState<BookingSummary | null>(null);
  useEffect(() => {
    let stopped = false, busy = false, revision: string | null = null;
    let controller: AbortController | null = null;
    async function update() {
      if (stopped || busy || document.hidden) return;
      busy = true;
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 10000);
      try {
        const response = await fetch(`/api/workspace/${organizationId}/booking-summary`, {cache: "no-store", signal: controller.signal});
        if (stopped) return;
        if (response.status === 401 || response.status === 403) {
          stopped = true; setSummary(null); return;
        }
        if (!response.ok) throw new Error("unavailable");
        const data = await response.json();
        if (stopped) return;
        if (!Number.isSafeInteger(data.count) || data.count < 0 || !Number.isSafeInteger(data.overdue) || data.overdue < 0 || typeof data.revision !== "string") throw new Error("invalid");
        setSummary({organizationId, count: data.count, overdue: data.overdue, stale: false});
        if (active && revision !== data.revision) router.refresh();
        revision = data.revision;
      } catch {
        if (!stopped) setSummary(previous => ({organizationId, count: previous?.organizationId === organizationId ? previous.count : 0, overdue: previous?.organizationId === organizationId ? previous.overdue : 0, stale: true}));
      } finally {clearTimeout(timeout); busy = false;}
    }
    void update();
    const timer = setInterval(() => void update(), 15000);
    const wake = () => void update();
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true; controller?.abort(); clearInterval(timer);
      window.removeEventListener("focus", wake); window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [organizationId, active, router]);
  return summary?.organizationId === organizationId ? summary : null;
}

export type BookingSummary = {organizationId: string; count: number; overdue: number; stale: boolean};

export function BookingRequestIndicator({summary: current}: {summary: BookingSummary | null}) {
  return <span aria-live="polite" aria-atomic="true">
    {current && current.count > 0 && <span className="booking-count" aria-label={`${current.count} bekleyen talep`}>{current.count}</span>}
    {current?.stale && <span className="booking-sync-warning" title="Talepler şu anda güncellenemiyor; bağlantı kurulunca tekrar denenecek." aria-label="Talep bilgisi güncel olmayabilir">!</span>}
  </span>;
}

export function BookingRequestAlert({summary, organizationId}: {summary: BookingSummary | null; organizationId: string}) {
  if (!summary || summary.organizationId !== organizationId || !summary.overdue) return null;
  return <section className="booking-overdue-alert" aria-label="Bekleyen randevu uyarısı">
    <div role="status" aria-live="polite" aria-atomic="true"><strong>{summary.overdue} randevu talebi en az 5 dakikadır yanıt bekliyor.</strong>
      <p>{summary.stale ? "Bağlantı kesildi; bu bilgi güncel olmayabilir. Bağlantı kurulunca yeniden kontrol edilecek." : "Müşterilerinizi bekletmemek için talepleri inceleyip onaylayın veya reddedin."}</p></div>
    <Link className="button secondary" href={`/workspace/${organizationId}/booking?status=pending`}>Talepleri incele</Link>
  </section>;
}
