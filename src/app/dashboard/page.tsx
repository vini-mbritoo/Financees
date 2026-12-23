"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CreditCard,
  Info,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { usePrivacy } from "@/components/providers";
import { Badge, Button, Card, EmptyState, MoneyValue, Skeleton } from "@/components/ui/primitives";
import { formatDateBR, formatMonthLong } from "@/lib/dates";
import { formatPercent } from "@/lib/money";

interface InsightItem {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  summary: string;
  status: string;
}

interface CardSummaryItem {
  card: { id: string; name: string; institution: string; last4: string; limitCents: number; color: string };
  usedCents: number;
  availableCents: number;
  usagePct: number;
  currentInvoice: { remainingCents: number; dueDate: string } | null;
}

interface TxItem {
  id: string;
  description: string;
  type: string;
  amountCents: number;
  occurredAt: string;
  categoryId: string | null;
  creditCardId: string | null;
}

interface DashboardData {
  referenceMonth: string;
  liquidAccountsCents: number;
  investmentsCurrentCents: number;
  investmentsReturnPct: number;
  openInvoicesCents: number;
  netWorthCents: number;
  monthlyIncomeCents: number;
  monthlyExpenseCents: number;
  monthlyBalanceCents: number;
  savingsRatePct: number;
  expenseDeltaPct: number;
  topCategories: Array<{ categoryId: string; categoryName: string; color: string; totalCents: number; sharePct: number }>;
  cardsSummary: CardSummaryItem[];
  recentTransactions: TxItem[];
  unreadInsights: InsightItem[];
  categories: Array<{ id: string; name: string }>;
  hasAnyData: boolean;
  user: { fullName: string; email: string; authMode: string };
}

export default function DashboardPage() {
  const router = useRouter();
  const { hidden } = usePrivacy();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [seeding, setSeeding] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/v1/dashboard");
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message ?? "Erro ao carregar painel.");
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar dashboard.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAskCopilot = (e: FormEvent) => {
    e.preventDefault();
    const q = prompt.trim();
    if (!q) {
      router.push("/chat");
      return;
    }
    router.push(`/chat?q=${encodeURIComponent(q)}`);
  };

  const handleDismissInsight = async (id: string) => {
    await fetch(`/api/v1/insights/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "dismissed" }),
    });
    load();
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await fetch("/api/v1/demo/seed", { method: "POST" });
      await load();
    } finally {
      setSeeding(false);
    }
  };

  const firstName = data?.user?.fullName?.split(" ")[0] ?? "por aqui";
  const catNameMap = new Map(data?.categories?.map((c) => [c.id, c.name]) ?? []);

  return (
    <AppShell
      title={data ? `Olá, ${firstName}` : "Início"}
      subtitle={data ? formatMonthLong(data.referenceMonth) : "Visão consolidada do seu dinheiro"}
      userEmail={data?.user?.email}
      onDataChanged={load}
    >
      {loading ? (
        <div className="space-y-5">
          <Skeleton className="h-36" />
          <Skeleton className="h-20" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56" />
            <Skeleton className="h-56" />
          </div>
        </div>
      ) : error ? (
        <Card className="text-center py-10 space-y-3">
          <p className="text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={load}>
            Tentar novamente
          </Button>
        </Card>
      ) : !data?.hasAnyData ? (
        <div className="space-y-6">
          <Card className="border-accent-ai/30">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-ai-soft)] text-accent-ai">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold">Bem-vindo ao Financees</h2>
                <p className="text-sm text-text-secondary">
                  Escolha como quer começar: conecte seu extrato gratuito (OFX/CSV), cadastre
                  sua primeira conta manualmente ou carregue dados de exemplo para explorar todas
                  as análises, cartões parcelados e o Copiloto IA.
                </p>
              </div>
            </div>
          </Card>

          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title="Seu painel financeiro está pronto para começar"
            description="Nenhum dado bancário real foi inserido. Você pode carregar dados fictícios de exemplo agora ou importar seu próprio extrato."
            action={
              <>
                <Button onClick={handleSeedDemo} disabled={seeding}>
                  <Sparkles className="h-4 w-4" />
                  {seeding ? "Preparando..." : "Carregar dados de exemplo"}
                </Button>
                <Link href="/connections">
                  <Button variant="secondary">
                    <Upload className="h-4 w-4" />
                    Importar extrato OFX/CSV
                  </Button>
                </Link>
                <Link href="/accounts">
                  <Button variant="secondary">
                    <Wallet className="h-4 w-4" />
                    Cadastrar conta
                  </Button>
                </Link>
              </>
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Hero Patrimônio Líquido */}
          <Card className="p-6">
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
                  Patrimônio líquido consolidado
                </p>
                <div className="text-3xl sm:text-4xl font-semibold tracking-tight text-text-primary">
                  <MoneyValue cents={data.netWorthCents} />
                </div>
                <p className="text-xs text-text-secondary">
                  Contas em patrimônio + investimentos/fundos − faturas em aberto
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 sm:gap-6 border-t border-border-subtle pt-4 md:border-t-0 md:pt-0">
                <div>
                  <p className="text-[11px] text-text-secondary">Em contas</p>
                  <p className="mt-0.5 text-sm sm:text-base font-semibold text-text-primary">
                    <MoneyValue cents={data.liquidAccountsCents} />
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-text-secondary">Investimentos</p>
                  <p className="mt-0.5 text-sm sm:text-base font-semibold text-accent">
                    <MoneyValue cents={data.investmentsCurrentCents} />
                  </p>
                  <p className="text-[11px] text-text-secondary tabular-nums">
                    {formatPercent(data.investmentsReturnPct, { signed: true })}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-text-secondary">Faturas abertas</p>
                  <p className="mt-0.5 text-sm sm:text-base font-semibold text-warning">
                    <MoneyValue cents={-data.openInvoicesCents} />
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Barra Conversacional do Copiloto IA (estilo Pierre) */}
          <Card className="p-4 border-accent-ai/30">
            <form onSubmit={handleAskCopilot} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-ai" />
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder='Pergunte ao Financees: "Quanto comprometi no próximo mês?"'
                  aria-label="Perguntar ao Copiloto Financees"
                  className="w-full rounded-lg border border-border-subtle bg-elevated pl-10 pr-3 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-accent-ai min-h-[44px]"
                />
              </div>
              <Button type="submit" variant="ai" className="min-h-[44px]">
                Perguntar
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                "Resumo dos cartões e próximas faturas",
                "Onde gastei mais neste mês?",
                "Quais são minhas assinaturas ativas?",
                "Simular 1800 em 6x",
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => router.push(`/chat?q=${encodeURIComponent(chip)}`)}
                  className="rounded-full border border-border-subtle bg-elevated px-3 py-1 text-xs text-text-secondary hover:border-accent-ai/40 hover:text-text-primary cursor-pointer transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
          </Card>

          {/* Feed de Insights Proativos */}
          {data.unreadInsights.length > 0 && (
            <section aria-labelledby="insights-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 id="insights-heading" className="text-sm font-semibold text-text-primary">
                  Atenção agora ({data.unreadInsights.length})
                </h2>
                <Link href="/chat?q=alertas" className="text-xs text-accent-ai hover:underline">
                  Analisar com Copiloto
                </Link>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {data.unreadInsights.slice(0, 4).map((ins) => {
                  const Icon = ins.severity === "info" ? Info : AlertTriangle;
                  const tone =
                    ins.severity === "critical"
                      ? "danger"
                      : ins.severity === "warning"
                        ? "warning"
                        : "info";
                  return (
                    <div
                      key={ins.id}
                      className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface p-4"
                    >
                      <Badge tone={tone} className="mt-0.5 shrink-0 px-1.5 py-1">
                        <Icon className="h-3.5 w-3.5" />
                      </Badge>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-medium text-text-primary leading-snug">
                          {ins.title}
                        </p>
                        <p className="text-xs text-text-secondary leading-relaxed">
                          {hidden
                            ? ins.summary.replace(/R\$\s?[\d.,]+/g, "R$ •••••")
                            : ins.summary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDismissInsight(ins.id)}
                        aria-label={`Dispensar alerta: ${ins.title}`}
                        className="rounded-md p-1 text-text-secondary hover:bg-elevated hover:text-text-primary cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Fluxo do Mês + Cartões */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Fluxo de {formatMonthLong(data.referenceMonth)}</h2>
                <Badge tone={data.monthlyBalanceCents >= 0 ? "positive" : "danger"}>
                  {data.monthlyBalanceCents >= 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  Poupança {formatPercent(data.savingsRatePct)}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-elevated p-3">
                  <p className="text-[11px] text-text-secondary">Entradas</p>
                  <p className="mt-1 text-sm font-semibold text-accent">
                    <MoneyValue cents={data.monthlyIncomeCents} />
                  </p>
                </div>
                <div className="rounded-lg bg-elevated p-3">
                  <p className="text-[11px] text-text-secondary">Saídas</p>
                  <p className="mt-1 text-sm font-semibold text-danger">
                    <MoneyValue cents={data.monthlyExpenseCents} />
                  </p>
                </div>
                <div className="rounded-lg bg-elevated p-3">
                  <p className="text-[11px] text-text-secondary">Saldo</p>
                  <p
                    className={`mt-1 text-sm font-semibold ${
                      data.monthlyBalanceCents >= 0 ? "text-accent" : "text-danger"
                    }`}
                  >
                    <MoneyValue cents={data.monthlyBalanceCents} signed />
                  </p>
                </div>
              </div>

              {data.topCategories.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <p className="text-xs font-medium text-text-secondary">Principais categorias</p>
                  {data.topCategories.slice(0, 4).map((cat) => (
                    <div key={cat.categoryId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-text-primary">{cat.categoryName}</span>
                        <span className="text-text-secondary tabular-nums">
                          <MoneyValue cents={cat.totalCents} /> · {formatPercent(cat.sharePct)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, cat.sharePct)}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Cartões em uso</h2>
                <Link href="/cards" className="text-xs text-accent hover:underline">
                  Ver faturas futuras
                </Link>
              </div>

              {data.cardsSummary.length === 0 ? (
                <p className="text-sm text-text-secondary py-6">
                  Nenhum cartão cadastrado ainda.
                </p>
              ) : (
                <div className="space-y-4">
                  {data.cardsSummary.map((cs) => (
                    <div key={cs.card.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CreditCard className="h-4 w-4 text-text-secondary shrink-0" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {cs.card.name}{" "}
                              <span className="text-xs text-text-secondary">•••• {cs.card.last4}</span>
                            </p>
                            <p className="text-[11px] text-text-secondary">
                              Fatura atual:{" "}
                              <MoneyValue cents={cs.currentInvoice?.remainingCents ?? 0} />
                              {cs.currentInvoice?.dueDate
                                ? ` · vence ${formatDateBR(cs.currentInvoice.dueDate)}`
                                : ""}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-medium tabular-nums text-text-secondary">
                          {formatPercent(cs.usagePct)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, cs.usagePct)}%`,
                            backgroundColor:
                              cs.usagePct >= 90
                                ? "var(--status-danger)"
                                : cs.usagePct >= 75
                                  ? "var(--status-warning)"
                                  : cs.card.color,
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>
                          Usado: <MoneyValue cents={cs.usedCents} />
                        </span>
                        <span>
                          Disponível: <MoneyValue cents={cs.availableCents} />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Últimas Movimentações */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Últimas movimentações</h2>
              <Link href="/transactions" className="text-xs text-accent hover:underline">
                Ver extrato completo
              </Link>
            </div>
            <div className="divide-y divide-border-subtle">
              {data.recentTransactions.map((tx) => {
                const isIncome = tx.type === "income";
                const isNeutral = tx.type === "transfer" || tx.type === "invoice_payment";
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text-primary">
                        {tx.description}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {formatDateBR(tx.occurredAt)} ·{" "}
                        {tx.categoryId ? (catNameMap.get(tx.categoryId) ?? "Outros") : "Geral"}
                        {tx.creditCardId ? " · Cartão" : ""}
                      </p>
                    </div>
                    <div
                      className={`shrink-0 text-sm font-semibold tabular-nums ${
                        isIncome
                          ? "text-accent"
                          : isNeutral
                            ? "text-text-secondary"
                            : "text-text-primary"
                      }`}
                    >
                      <MoneyValue
                        cents={isIncome ? tx.amountCents : isNeutral ? tx.amountCents : -tx.amountCents}
                        signed={isIncome}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
