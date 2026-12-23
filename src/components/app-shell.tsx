"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  CreditCard,
  Eye,
  EyeOff,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { usePrivacy, useTheme } from "@/components/providers";
import { Button } from "@/components/ui/primitives";
import { QuickTransactionModal } from "@/components/quick-transaction-modal";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Início", icon: LayoutDashboard },
  { href: "/chat", label: "Copiloto IA", icon: Sparkles, accent: true },
  { href: "/accounts", label: "Contas", icon: Wallet },
  { href: "/transactions", label: "Lançamentos", icon: ArrowLeftRight },
  { href: "/cards", label: "Cartões & Faturas", icon: CreditCard },
  { href: "/investments", label: "Investimentos", icon: PiggyBank },
  { href: "/planning", label: "Planejamento", icon: Target },
  { href: "/connections", label: "Conexões & OFX", icon: Link2 },
  { href: "/settings", label: "Configurações", icon: Settings },
];

const MOBILE_BOTTOM_ITEMS = [
  { href: "/dashboard", label: "Início", icon: LayoutDashboard },
  { href: "/cards", label: "Cartões", icon: CreditCard },
  { href: "/chat", label: "Copiloto", icon: Sparkles, accent: true },
  { href: "/investments", label: "Patrimônio", icon: PiggyBank },
];

export function AppShell({
  title,
  subtitle,
  children,
  onDataChanged,
  userEmail,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onDataChanged?: () => void;
  userEmail?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { hidden, toggleHidden } = usePrivacy();
  const [quickOpen, setQuickOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      {/* Sidebar Desktop */}
      <aside
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col border-r border-border-subtle bg-surface"
        aria-label="Navegação principal"
      >
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-border-subtle">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-elevated border border-border-subtle">
            <span className="text-base font-bold text-accent">F</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold tracking-tight">Financees</span>
            <span className="h-1.5 w-1.5 rounded-full bg-accent-ai" aria-hidden="true" />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? item.accent
                      ? "bg-[var(--accent-ai-soft)] text-accent-ai border border-accent-ai/25"
                      : "bg-elevated text-text-primary border border-border-subtle"
                    : item.accent
                      ? "text-accent-ai/90 hover:bg-[var(--accent-ai-soft)] border border-transparent"
                      : "text-text-secondary hover:text-text-primary hover:bg-elevated/60 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border-subtle p-3 space-y-2">
          {userEmail && (
            <p className="truncate px-2 text-xs text-text-secondary" title={userEmail}>
              {userEmail}
            </p>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-text-secondary hover:bg-elevated hover:text-text-primary cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:pl-60 flex min-h-screen min-w-0 flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-border-subtle bg-canvas/90 backdrop-blur px-4 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <h1 className="truncate text-lg sm:text-xl font-semibold tracking-tight text-text-primary">
              {title}
            </h1>
            {subtitle && (
              <p className="hidden sm:block truncate text-xs text-text-secondary">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleHidden}
              aria-label={hidden ? "Mostrar valores monetários" : "Ocultar valores monetários"}
              title={hidden ? "Mostrar valores" : "Modo privacidade"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary hover:text-text-primary cursor-pointer"
            >
              {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              title={theme === "dark" ? "Tema claro" : "Tema escuro"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary hover:text-text-primary cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Button
              size="sm"
              onClick={() => setQuickOpen(true)}
              aria-label="Novo lançamento"
              className="h-10 px-3 sm:px-4"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Novo lançamento</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile PWA */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border-subtle bg-surface/95 backdrop-blur lg:hidden"
        aria-label="Navegação móvel"
      >
        {MOBILE_BOTTOM_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active
                  ? item.accent
                    ? "text-accent-ai"
                    : "text-accent"
                  : item.accent
                    ? "text-accent-ai/80"
                    : "text-text-secondary"
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.1 : 1.75} />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium text-text-secondary cursor-pointer"
          aria-label="Abrir menu completo"
        >
          <Menu className="h-5 w-5" strokeWidth={1.75} />
          <span>Menu</span>
        </button>
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 lg:hidden flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] h-full bg-surface border-l border-border-subtle flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
              <span className="font-semibold text-base">Financees</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="p-2 rounded-lg text-text-secondary hover:bg-elevated cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ${
                      active ? "bg-elevated text-text-primary" : "text-text-secondary hover:bg-elevated"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <Button variant="secondary" onClick={handleLogout} className="w-full">
              <LogOut className="h-4 w-4" />
              Sair da conta
            </Button>
          </div>
        </div>
      )}

      <QuickTransactionModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onCreated={() => {
          onDataChanged?.();
          router.refresh();
        }}
      />
    </div>
  );
}
