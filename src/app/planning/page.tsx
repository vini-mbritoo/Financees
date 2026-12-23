"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Repeat, ShieldCheck, Target, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  MoneyValue,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { formatDateBR, formatMonthLong } from "@/lib/dates";
import { formatPercent, parseBRLToCents } from "@/lib/money";
import type { BudgetStatusDTO } from "@/server/services/planning-service";
import type { CategoryRecord, GoalRecord, RecurringItemRecord } from "@/server/storage/types";

interface PlanningResponse {
  referenceMonth: string;
  budgets: BudgetStatusDTO[];
  goals: Array<GoalRecord & { effectiveCurrentCents: number; progressPct: number }>;
  recurring: RecurringItemRecord[];
  monthlyRecurringTotalCents: number;
  avgMonthlyExpenseCents: number;
  recommendedEmergencyFundCents: number;
  highLiquidityTotalCents: number;
  emergencyCoverageMonths: number;
  categories: CategoryRecord[];
}

export default function PlanningPage() {
  const [tab, setTab] = useState<"budgets" | "goals" | "recurring">("budgets");
  const [data, setData] = useState<PlanningResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [budgetOpen, setBudgetOpen] = useState(false);
  const [bCatId, setBCatId] = useState("");
  const [bLimit, setBLimit] = useState("1000,00");

  const [goalOpen, setGoalOpen] = useState(false);
  const [gName, setGName] = useState("");
  const [gKind, setGKind] = useState<GoalRecord["kind"]>("purchase");
  const [gTarget, setGTarget] = useState("10000,00");
  const [gCurrent, setGCurrent] = useState("0,00");

  const [recOpen, setRecOpen] = useState(false);
  const [rName, setRName] = useState("");
  const [rAmount, setRAmount] = useState("49,90");
  const [rDueDay, setRDueDay] = useState("10");
  const [rIsSub, setRIsSub] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/budgets");
      const json = await res.json();
      setData(json.data);
      const firstExp = json.data?.categories?.find((c: CategoryRecord) => c.kind === "expense");
      if (!bCatId && firstExp) setBCatId(firstExp.id);
    } finally {
      setLoading(false);
    }
  }, [bCatId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    const limitCents = parseBRLToCents(bLimit);
    if (!limitCents || limitCents <= 0) return;
    await fetch("/api/v1/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId: bCatId, limitCents }),
    });
    setBudgetOpen(false);
    load();
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    const targetCents = parseBRLToCents(gTarget);
    const currentCents = parseBRLToCents(gCurrent) ?? 0;
    if (!targetCents || targetCents <= 0) return;
    await fetch("/api/v1/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: gName, kind: gKind, targetCents, currentCents }),
    });
    setGName("");
    setGoalOpen(false);
    load();
  };

  const handleSaveRec = async (e: FormEvent) => {
    e.preventDefault();
    const expectedAmountCents = parseBRLToCents(rAmount);
    if (!expectedAmountCents || expectedAmountCents <= 0) return;
    await fetch("/api/v1/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: rName,
        expectedAmountCents,
        dueDay: Number(rDueDay),
        isSubscription: rIsSub,
        frequency: "monthly",
      }),
    });
    setRName("");
    setRecOpen(false);
    load();
  };

  const expenseCats = data?.categories.filter((c) => c.kind === "expense") ?? [];

  return (
    <AppShell
      title="Planejamento"
      subtitle={data ? `Orçamentos, metas e assinaturas · ${formatMonthLong(data.referenceMonth)}` : "Metas e controle mensal"}
      onDataChanged={load}
    >
      <div className="space-y-6">
        {/* Reserva de emergência sugerida */}
        {data && (
          <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-accent/25">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary-soft)] text-accent">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">Cobertura da Reserva de Emergência</p>
                <p className="text-xs text-text-secondary">
                  Baseada em liquidez imediata (contas + ativos D+0/D+1) ÷ média mensal de gastos.
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xl font-semibold text-accent tabular-nums">
                {data.emergencyCoverageMonths} meses
              </p>
              <p className="text-xs text-text-secondary">
                Meta 6m: <MoneyValue cents={data.recommendedEmergencyFundCents} />
              </p>
            </div>
          </Card>
        )}

        {/* Abas */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-border-subtle bg-elevated p-1 gap-1">
            {(
              [
                ["budgets", "Orçamentos"],
                ["goals", "Metas"],
                ["recurring", "Assinaturas & Fixas"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                  tab === k
                    ? "bg-surface text-text-primary border border-border-subtle"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Button
            onClick={() => {
              if (tab === "budgets") setBudgetOpen(true);
              else if (tab === "goals") setGoalOpen(true);
              else setRecOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {tab === "budgets" ? "Novo orçamento" : tab === "goals" ? "Nova meta" : "Nova assinatura/fixa"}
          </Button>
        </div>

        {loading || !data ? (
          <Skeleton className="h-56" />
        ) : tab === "budgets" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.budgets.length === 0 ? (
              <Card className="md:col-span-2 py-10 text-center text-sm text-text-secondary">
                Nenhum orçamento configurado neste mês. Defina tetos por categoria para receber alertas automáticos.
              </Card>
            ) : (
              data.budgets.map((b) => (
                <Card key={b.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-semibold">{b.categoryName}</p>
                      <p className="text-xs text-text-secondary">
                        <MoneyValue cents={b.spentCents} /> de <MoneyValue cents={b.limitCents} />
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          b.status === "exceeded"
                            ? "danger"
                            : b.status === "warning"
                              ? "warning"
                              : "positive"
                        }
                      >
                        {formatPercent(b.usedPct)}
                      </Badge>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v1/budgets/${b.id}`, { method: "DELETE" });
                          load();
                        }}
                        aria-label={`Excluir orçamento ${b.categoryName}`}
                        className="p-1 text-text-secondary hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, b.usedPct)}%`,
                        backgroundColor:
                          b.status === "exceeded"
                            ? "var(--status-danger)"
                            : b.status === "warning"
                              ? "var(--status-warning)"
                              : "var(--accent-primary)",
                      }}
                    />
                  </div>
                  <p className="text-xs text-text-secondary">
                    {b.remainingCents >= 0 ? (
                      <>Restam <MoneyValue cents={b.remainingCents} className="text-text-primary font-medium" /></>
                    ) : (
                      <>Excedido em <MoneyValue cents={Math.abs(b.remainingCents)} className="text-danger font-medium" /></>
                    )}
                  </p>
                </Card>
              ))
            )}
          </div>
        ) : tab === "goals" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.goals.length === 0 ? (
              <Card className="md:col-span-2 py-10 text-center text-sm text-text-secondary">
                Nenhuma meta cadastrada ainda. Crie sua reserva de emergência ou próximo objetivo financeiro.
              </Card>
            ) : (
              data.goals.map((g) => (
                <Card key={g.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Target className="h-4 w-4 text-accent-ai mt-1 shrink-0" />
                      <div>
                        <p className="text-base font-semibold">{g.name}</p>
                        <p className="text-xs text-text-secondary">
                          {g.targetDate ? `Prazo: ${formatDateBR(g.targetDate)}` : "Sem prazo definido"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/v1/goals/${g.id}`, { method: "DELETE" });
                        load();
                      }}
                      aria-label={`Excluir meta ${g.name}`}
                      className="p-1 text-text-secondary hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>
                      <MoneyValue cents={g.effectiveCurrentCents} className="font-semibold text-text-primary" /> de{" "}
                      <MoneyValue cents={g.targetCents} />
                    </span>
                    <span className="font-semibold text-accent tabular-nums">
                      {formatPercent(g.progressPct)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${Math.min(100, g.progressPct)}%` }}
                    />
                  </div>
                </Card>
              ))
            )}
          </div>
        ) : (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-accent-ai" />
                <h2 className="text-base font-semibold">Compromissos mensais recorrentes</h2>
              </div>
              <p className="text-sm font-semibold">
                <MoneyValue cents={data.monthlyRecurringTotalCents} /> /mês
              </p>
            </div>
            {data.recurring.length === 0 ? (
              <p className="text-sm text-text-secondary py-6 text-center">
                Nenhuma conta fixa ou assinatura cadastrada.
              </p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {data.recurring.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{r.name}</p>
                        <Badge tone={r.isSubscription ? "ai" : "default"}>
                          {r.isSubscription ? "Assinatura" : "Conta fixa"}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-secondary">Vence todo dia {r.dueDay}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold">
                        <MoneyValue cents={r.expectedAmountCents} />
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v1/recurring/${r.id}`, { method: "DELETE" });
                          load();
                        }}
                        aria-label={`Excluir ${r.name}`}
                        className="p-1 text-text-secondary hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>

      <Modal open={budgetOpen} onClose={() => setBudgetOpen(false)} title="Definir orçamento mensal">
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <Field label="Categoria" htmlFor="b-cat">
            <Select id="b-cat" value={bCatId} onChange={(e) => setBCatId(e.target.value)} required>
              {expenseCats.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Limite mensal (R$)" htmlFor="b-lim">
            <Input id="b-lim" value={bLimit} onChange={(e) => setBLimit(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setBudgetOpen(false)}>Cancelar</Button>
            <Button type="submit">Salvar</Button>
          </div>
        </form>
      </Modal>

      <Modal open={goalOpen} onClose={() => setGoalOpen(false)} title="Nova meta financeira">
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <Field label="Nome da meta" htmlFor="g-name">
            <Input id="g-name" value={gName} onChange={(e) => setGName(e.target.value)} required />
          </Field>
          <Field label="Tipo" htmlFor="g-kind">
            <Select id="g-kind" value={gKind} onChange={(e) => setGKind(e.target.value as GoalRecord["kind"])}>
              <option value="emergency_fund">Reserva de emergência</option>
              <option value="purchase">Compra / Viagem</option>
              <option value="retirement">Aposentadoria</option>
              <option value="debt_payoff">Quitação de dívida</option>
              <option value="custom">Personalizada</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Alvo (R$)" htmlFor="g-target">
              <Input id="g-target" value={gTarget} onChange={(e) => setGTarget(e.target.value)} required />
            </Field>
            <Field label="Já guardado (R$)" htmlFor="g-curr">
              <Input id="g-curr" value={gCurrent} onChange={(e) => setGCurrent(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setGoalOpen(false)}>Cancelar</Button>
            <Button type="submit">Salvar meta</Button>
          </div>
        </form>
      </Modal>

      <Modal open={recOpen} onClose={() => setRecOpen(false)} title="Nova assinatura ou conta fixa">
        <form onSubmit={handleSaveRec} className="space-y-4">
          <Field label="Nome" htmlFor="r-name">
            <Input id="r-name" placeholder="Ex.: Internet, Netflix, Aluguel" value={rName} onChange={(e) => setRName(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor (R$)" htmlFor="r-amt">
              <Input id="r-amt" value={rAmount} onChange={(e) => setRAmount(e.target.value)} required />
            </Field>
            <Field label="Dia de vencimento" htmlFor="r-day">
              <Input id="r-day" type="number" min={1} max={31} value={rDueDay} onChange={(e) => setRDueDay(e.target.value)} required />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
            <input type="checkbox" checked={rIsSub} onChange={(e) => setRIsSub(e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" />
            É uma assinatura digital/serviço recorrente
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRecOpen(false)}>Cancelar</Button>
            <Button type="submit">Salvar</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
