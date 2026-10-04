import Link from "next/link";
export function WorkspaceNav({organizationId,active}:{organizationId:string;active:string}) {
  const base = `/workspace/${organizationId}`;
  return <nav className="workspace-nav" aria-label="İşletme menüsü">{[{id:"overview",label:"Genel bakış",href:base},{id:"calendar",label:"Takvim",href:`${base}/calendar`},{id:"employees",label:"Çalışanlar",href:`${base}/employees`},{id:"services",label:"Hizmetler",href:`${base}/services`},{id:"customers",label:"Müşteriler",href:`${base}/customers`},{id:"assignments",label:"Hizmet eşleştirme",href:`${base}/assignments`},{id:"hours",label:"Çalışma saatleri",href:`${base}/hours`},{id:"blocks",label:"Zaman blokları",href:`${base}/blocks`}].map(x=><Link key={x.id} href={x.href} aria-current={active === x.id ? "page" : undefined}>{x.label}</Link>)}</nav>;
}
