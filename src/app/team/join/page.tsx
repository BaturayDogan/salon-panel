import Link from 'next/link';
import {requireUser} from '@/server/auth/session';
import {JoinTeamForm} from '@/features/blocks/forms';
export const dynamic='force-dynamic';
export const metadata={title:'Ekibe katıl'};
export default async function Join(){await requireUser();return <main id="main-content" className="onboarding-page"><Link className="brand" href="/dashboard">Salon.</Link><section className="card onboarding-card"><p className="eyebrow">ÇALIŞAN ERİŞİMİ</p><h1>Ekibinize katılın.</h1><p className="workspace-note">İşletme sahibinin sizin için oluşturduğu tek kullanımlık kodu girin.</p><JoinTeamForm/></section></main>;}
