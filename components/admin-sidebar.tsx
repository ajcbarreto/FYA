"use client";

import { NavigationLink as Link } from "@/components/navigation-link";
import { usePathname } from "next/navigation";
import { isDashboardLinkActive } from "@/lib/dashboard-navigation";
import { DashboardLinkStatus } from "@/components/dashboard-link-status";
import type { ComponentType } from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  Settings,
  FileText,
  PawPrint,
  Bot,
} from "lucide-react";
import type { Locale } from "@/lib/i18n/config";

type AdminSidebarProps = {
  locale: Locale;
};

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

export function AdminSidebar({ locale }: AdminSidebarProps) {
  const pathname = usePathname();
  const copy =
    locale === "pt"
      ? {
          subtitle: "Administração",
          links: {
            dashboard: "Visao geral",
            shelters: "Canis",
            users: "Utilizadores",
            settings: "Configurações",
          },
        }
      : {
          subtitle: "Administration",
          links: {
            dashboard: "Overview",
            shelters: "Shelters",
            users: "Users",
            settings: "Settings",
          },
        };

  const items: NavItem[] = [
    {
      href: `/${locale}/admin/contactos`,
      label: locale === "pt" ? "Parcerias e apoio" : "Partnerships and support",
      icon: FileText,
    },
    {
      href: `/${locale}/admin/avaliacoes`,
      label: locale === "pt" ? "Moderação de avaliações" : "Review moderation",
      icon: Users,
    },
    {
      href: `/${locale}/admin/controlo`,
      label: locale === "pt" ? "Centro de controlo" : "Control centre",
      icon: Bot,
    },
    {
      href: `/${locale}/admin/pilotos`,
      label: locale === "pt" ? "Pedidos de piloto" : "Pilot requests",
      icon: Building2,
    },
    {
      href: `/${locale}/admin/privacidade`,
      label: locale === "pt" ? "Privacidade" : "Privacy",
      icon: Users,
    },
    {
      href: `/${locale}/admin`,
      label: copy.links.dashboard,
      icon: LayoutDashboard,
    },
    {
      href: `/${locale}/admin/canis`,
      label: copy.links.shelters,
      icon: Building2,
    },
    {
      href: `/${locale}/admin/anuncios`,
      label:
        locale === "pt" ? "Anúncios de particulares" : "Individual listings",
      icon: PawPrint,
    },
    {
      href: `/${locale}/admin/utilizadores`,
      label: copy.links.users,
      icon: Users,
    },
    {
      href: `/${locale}/admin/configuracoes`,
      label: copy.links.settings,
      icon: Settings,
    },
  ];

  return (
    <aside className="min-w-0 w-full shrink-0 rounded-2xl border border-border/25 bg-card p-3 lg:sticky lg:top-24 lg:h-fit lg:w-72 lg:p-4">
      <div className="mb-1 hidden px-3 py-2 lg:mb-4 lg:block">
        <h2 className="text-lg font-bold text-primary">
          FYA (Find Your Animal)
        </h2>
        <p className="text-xs text-muted-foreground">{copy.subtitle}</p>
      </div>
      <nav
        aria-label={copy.subtitle}
        className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = isDashboardLinkActive(
            pathname,
            item.href,
            `/${locale}/admin`,
          );

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors lg:gap-3 lg:px-4 lg:py-3 ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-primary"
              }`}
            >
              <Icon aria-hidden className="h-4 w-4 shrink-0" />
              <span className="font-semibold">{item.label}</span>
              <DashboardLinkStatus />
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
