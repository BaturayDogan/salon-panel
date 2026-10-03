import type { IconName } from "@/components/ui/icon";

export const navigation: { href: string; label: string; icon: IconName; description: string; stage: string }[] = [
  { href: "/dashboard", label: "Genel bakış", icon: "grid", description: "İşletmenizin günlük özeti.", stage: "5" },
  { href: "/calendar", label: "Takvim", icon: "calendar", description: "Çalışanların programı ve müsait saatleri tek yerde olacak.", stage: "5" },
  { href: "/appointments", label: "Randevular", icon: "list", description: "Randevu oluşturma, değiştirme ve iptal işlemlerini buradan yöneteceksiniz.", stage: "4" },
  { href: "/customers", label: "Müşteriler", icon: "users", description: "Müşteri bilgileri ve ziyaret geçmişi burada yer alacak.", stage: "3" },
  { href: "/employees", label: "Çalışanlar", icon: "person", description: "Ekibinizi, sundukları hizmetleri ve çalışma saatlerini yöneteceksiniz.", stage: "3" },
  { href: "/services", label: "Hizmetler", icon: "scissors", description: "Hizmetleri, sürelerini ve liste fiyatlarını burada tanımlayacaksınız.", stage: "3" },
  { href: "/revenue", label: "Gelir", icon: "chart", description: "Kaydedilen tahsilatlar ve yetkinize uygun gelir raporları burada yer alacak.", stage: "6" },
  { href: "/settings", label: "Ayarlar", icon: "settings", description: "İşletme, şube ve kullanıcı ayarları buradan yönetilecek.", stage: "2–3" },
];
