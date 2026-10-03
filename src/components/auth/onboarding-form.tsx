"use client";
import { useActionState } from "react";
import { createOrganization, type FormState } from "@/server/auth/actions";
export function OnboardingForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(createOrganization, {} as FormState);
  return <form action={action} className="account-form"><input type="hidden" name="request_id" value={requestId} /><label>İşletme adı<input name="business_name" placeholder="Örneğin: Studio 34" required minLength={2} maxLength={100} autoComplete="organization" /></label><label>İlk şubenin adı<input name="location_name" defaultValue="Merkez" required minLength={2} maxLength={100} /></label><p className="form-info">İlk işletme yöneticisi siz olacaksınız. Saat dilimi İstanbul, para birimi Türk lirası olarak başlayacak.</p>{state.error && <p className="form-error" role="alert">{state.error}</p>}<button className="button primary" disabled={pending}>{pending ? "İşletmeniz oluşturuluyor…" : "İşletmemi oluştur"}</button></form>;
}
