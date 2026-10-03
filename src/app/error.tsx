"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="standalone-state" role="alert"><h1>Sayfa yüklenemedi.</h1><p>Geçici bir sorun oluştu. Tekrar deneyebilirsiniz.</p><button className="button primary" onClick={reset}>Tekrar dene</button></div>;
}
