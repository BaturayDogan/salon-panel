import Link from "next/link";
import {WorkspaceNav} from "@/features/catalog/workspace-nav";
import { notFound } from "next/navigation";
import { requireMembership } from "@/server/auth/session";
import { logout } from "@/server/auth/actions";
import { Icon } from "@/components/ui/icon";
export const metadata = { title: "Çalışma alanı" };
export const dynamic = "force-dynamic";
export default async function Workspace({ params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  const { supabase, membership } = await requireMembership(organizationId);
  const [organizationResult, locationsResult] = await Promise.all([
    supabase.from("organizations").select("id,name,currency").eq("id",organizationId).maybeSingle(),
    supabase.from("locations").select("id,name,timezone").eq("organization_id",organizationId).order("created_at"),
  ]);
  if (organizationResult.error || locationsResult.error) throw new Error("Çalışma alanı şu anda okunamıyor.");
  const organization = organizationResult.data;
  if (!organization) notFound();
  const roleLabels: Record<string,string> = { owner:"İşletme sahibi", manager:"Yönetici", employee:"Çalışan" };
  return <main id="main-content" className="workspace-page"><div className="onboarding-top"><Link className="brand" href="/dashboard">Salon.</Link><form action={logout}><button className="button secondary">Çıkış yap</button></form></div><WorkspaceNav organizationId={organizationId} active="overview"/><div className="page-heading"><div><p className="eyebrow">ÇALIŞMA ALANINIZ</p><h1>{organization.name}</h1><p>{roleLabels[membership.role]} · {organization.currency}</p></div></div><section className="card workspace-ready"><Icon name="check" size={28} /><h2>İşletmenizin temeli hazır.</h2><p>Bu bilgiler hesabınıza bağlı gerçek işletme kaydından geliyor. Ekibinizi, müşterilerinizi, hizmetlerinizi ve çalışma saatlerinizi buradan yönetebilirsiniz. Günlük takvimden randevu ekleyebilir, saatini değiştirebilir ve iptal edebilirsiniz.</p><div className="setup-actions"><Link className="button primary" href={`/workspace/${organizationId}/calendar`}>Randevu takvimi</Link><Link className="button primary" href={`/workspace/${organizationId}/employees`}>Çalışanları yönet</Link><Link className="button secondary" href={`/workspace/${organizationId}/services`}>Hizmetleri yönet</Link><Link className="button secondary" href={`/workspace/${organizationId}/customers`}>Müşteriler</Link><Link className="button secondary" href={`/workspace/${organizationId}/assignments`}>Hizmet eşleştirme</Link><Link className="button secondary" href={`/workspace/${organizationId}/hours`}>Çalışma saatleri</Link><Link className="button secondary" href={`/workspace/${organizationId}/blocks`}>Zamanı kapat</Link></div></section><section className="card workspace-locations"><h2>Erişebildiğiniz şubeler</h2>{locationsResult.data?.length ? <ul>{locationsResult.data.map(location => <li key={location.id}><Icon name="grid" size={20} /><div><strong>{location.name}</strong><small>{location.timezone}</small></div></li>)}</ul> : <p>Henüz size atanmış bir şube yok. İşletme sahibiyle görüşün.</p>}</section><p className="workspace-note">Örnek paneli ayrıca <Link href="/demo/dashboard">demo alanında</Link> inceleyebilirsiniz. Demo rakamları işletmenizin verileri değildir.</p></main>;
}
