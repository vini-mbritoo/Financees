"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, CreditCard, Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  MoneyValue,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { detectBankBrand } from "@/lib/bank-brands";
import { currentMonthKey, formatDateBR, formatMonthShort, todayISO } from "@/lib/dates";
import { formatPercent, parseBRLToCents } from "@/lib/money";
import type { CardSummaryDTO } from "@/server/services/credit-card-engine";
import type { AccountRecord } from "@/server/storage/types";

const STATUS_BADGE: Record<string, { label: string; tone: "default" | "positive" | "warning" | "danger" | "info" }> = {
  open: { label: "Aberta", tone: "info" },
  closed: { label: "Fechada", tone: "warning" },
  paid: { label: "Paga", tone: "positive" },
  partial: { label: "Parcial", tone: "warning" },
  overdue: { label: "Vencida", tone: "danger" },
};

export default function CardsPage() {
  const [cards, setCards] = useState<CardSummaryDTO[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [totals, setTotals] = useState({ limitCents: 0, usedCents: 0, availableCents: 0 });
  const [loading, setLoading] = useState(true);
  const [selectedCardId, setSelectedCardId] = useState<string>("");
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());

  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cInst, setCInst] = useState("");
  const [cLast4, setCLast4] = useState("1234");
  const [cLimit, setCLimit] = useState("5000,00");
  const [cClosing, setCClosing] = useState("20");
  const [cDue, setCDue] = useState("27");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [payModal, setPayModal] = useState<{
    cardId: string;
    invoiceId: string;
    remainingCents: number;
    referenceMonth: string;
  } | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");

  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [eName, setEName] = useState("");
  const [eInst, setEInst] = useState("");
  const [eLimit, setELimit] = useState("");
  const [eClosing, setEClosing] = useState("");
  const [eDue, setEDue] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const openEditCard = (card: CardSummaryDTO["card"]) => {
    setEditingCardId(card.id);
    setEName(card.name);
    setEInst(card.institution);
    setELimit((card.limitCents / 100).toFixed(2).replace(".", ","));
    setEClosing(String(card.closingDay));
    setEDue(String(card.dueDay));
    setEditError(null);
  };

  const handleEditCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCardId) return;
    const limitCents = parseBRLToCents(eLimit);
    if (limitCents === null || limitCents < 0) {
      setEditError("Limite inválido.");
      return;
    }
    setEditError(null);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/v1/cards/${editingCardId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: eName.trim(),
          institution: eInst.trim(),
          limitCents,
          closingDay: Number(eClosing),
          dueDay: Number(eDue),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error?.message ?? "Erro ao atualizar cartão.");
        return;
      }
      setEditingCardId(null);
      await load();
    } finally {
      setEditSaving(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/cards");
      const json = await res.json();
      const list: CardSummaryDTO[] = json.data?.cards ?? [];
      setCards(list);
      setAccounts(json.data?.accounts ?? []);
      setTotals(json.data?.totals ?? { limitCents: 0, usedCents: 0, availableCents: 0 });
      if (!selectedCardId && list[0]) setSelectedCardId(list[0].card.id);
      if (!payAccountId && json.data?.accounts?.[0]) setPayAccountId(json.data.accounts[0].id);
    } finally {
      setLoading(false);
    }
  }, [selectedCardId, payAccountId]);

  useEffect(() => {
    load();
  }, [load]);

  const active = cards.find((c) => c.card.id === selectedCardId) ?? cards[0] ?? null;
  const activeInv = active?.timeline.find((t) => t.referenceMonth === selectedMonth) ?? active?.currentInvoice ?? null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const limitCents = parseBRLToCents(cLimit);
    if (limitCents === null || limitCents < 0) {
      setFormError("Limite inválido.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v1/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cName,
          institution: cInst,
          brand: "Mastercard",
          last4: cLast4,
          limitCents,
          closingDay: Number(cClosing),
          dueDay: Number(cDue),
          color: "#34D399",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error?.message ?? "Erro ao criar cartão.");
        return;
      }
      setCName("");
      setCInst("");
      setCreateOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (e: FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    const cents = parseBRLToCents(payAmount);
    if (!cents || cents <= 0) return;
    const res = await fetch(
      `/api/v1/cards/${payModal.cardId}/invoices/${payModal.invoiceId}/pay`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: payAccountId,
          amountCents: cents,
          paidAt: todayISO(),
        }),
      },
    );
    if (res.ok) {
      setPayModal(null);
      await load();
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    await fetch(`/api/v1/cards/${cardId}`, { method: "DELETE" });
    setSelectedCardId("");
    load();
  };

  return (
    <AppShell
      title="Cartões & Faturas"
      subtitle="Limite em uso, compras parceladas e projeção das próximas faturas"
      onDataChanged={load}
    >
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-0">
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Limite total</p>
              <p className="mt-0.5 text-base sm:text-lg font-semibold">
                <MoneyValue cents={totals.limitCents} />
              </p>
            </Card>
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Em uso</p>
              <p className="mt-0.5 text-base sm:text-lg font-semibold text-warning">
                <MoneyValue cents={totals.usedCents} />
              </p>
            </Card>
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Disponível</p>
              <p className="mt-0.5 text-base sm:text-lg font-semibold text-accent">
                <MoneyValue cents={totals.availableCents} />
              </p>
            </Card>
          </div>
          <Button onClick={() => setCreateOpen(true)} size="lg">
            <Plus className="h-4 w-4" />
            Adicionar cartão
          </Button>
        </div>

        {loading ? (
          <Skeleton className="h-64" />
        ) : !active ? (
          <EmptyState
            icon={<CreditCard className="h-6 w-6" />}
            title="Nenhum cartão cadastrado"
            description="Cadastre seus cartões para projetar faturas futuras e acompanhar o limite disponível."
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Cadastrar primeiro cartão
              </Button>
            }
          />
        ) : (
          <div className="space-y-5 min-w-0">

            <div className="flex max-w-full min-w-0 gap-3 overflow-x-auto pb-1">
              {cards.map((cs) => {
                const isSel = cs.card.id === active.card.id;
                const brand = detectBankBrand(cs.card.institution, cs.card.name);
                const barColor = cs.overLimit
                  ? "var(--status-danger)"
                  : brand.isKnown
                    ? brand.accentColor
                    : cs.card.color;
                return (
                  <button
                    key={cs.card.id}
                    type="button"
                    onClick={() => setSelectedCardId(cs.card.id)}
                    className={`min-w-[235px] text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                      isSel
                        ? "border-accent bg-surface"
                        : "border-border-subtle bg-surface/60 hover:bg-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold"
                          style={
                            brand.isKnown
                              ? { background: brand.gradient, color: brand.textColor }
                              : { backgroundColor: "var(--bg-elevated)", color: "var(--text-secondary)" }
                          }
                        >
                          {brand.isKnown ? brand.monogram : <CreditCard className="h-3.5 w-3.5" />}
                        </span>
                        <span className="text-sm font-semibold truncate">{cs.card.name}</span>
                      </div>
                      <span className="text-xs text-text-secondary tabular-nums">
                        {formatPercent(cs.usagePct)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-text-secondary">
                      {cs.card.institution} · •••• {cs.card.last4}
                    </p>
                    <div className="mt-3 h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, cs.usagePct)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-text-secondary">
                      Disp.: <MoneyValue cents={cs.availableCents} className="text-text-primary font-medium" />
                    </p>
                  </button>
                );
              })}
            </div>

            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">
                    Linha do tempo de faturas — {active.card.name}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Fecha dia {active.card.closingDay} · Vence dia {active.card.dueDay}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditCard(active.card)}
                    aria-label={`Editar cartão ${active.card.name}`}
                    className="rounded-md p-2 text-text-secondary hover:bg-elevated hover:text-text-primary cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCard(active.card.id)}
                    aria-label={`Excluir cartão ${active.card.name}`}
                    className="rounded-md p-2 text-text-secondary hover:bg-elevated hover:text-danger cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex max-w-full min-w-0 gap-2 overflow-x-auto pb-2">
                {active.timeline.map((inv) => {
                  const selected = inv.referenceMonth === selectedMonth;
                  return (
                    <button
                      key={inv.referenceMonth}
                      type="button"
                      onClick={() => setSelectedMonth(inv.referenceMonth)}
                      className={`min-w-[120px] rounded-xl border px-3 py-3 text-left cursor-pointer transition-colors ${
                        selected
                          ? "border-accent-ai bg-[var(--accent-ai-soft)]"
                          : "border-border-subtle bg-elevated hover:border-text-secondary/40"
                      }`}
                    >
                      <p className="text-xs font-medium text-text-secondary">
                        {formatMonthShort(inv.referenceMonth)}
                        {inv.isCurrent ? " •" : ""}
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        <MoneyValue cents={inv.remainingCents} />
                      </p>
                      <p className="mt-0.5 text-[11px] text-text-secondary">
                        {STATUS_BADGE[inv.status]?.label ?? inv.status}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeInv && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border-subtle bg-elevated p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">
                        Fatura {formatMonthShort(activeInv.referenceMonth)}
                      </span>
                      <Badge tone={STATUS_BADGE[activeInv.status]?.tone ?? "default"}>
                        {STATUS_BADGE[activeInv.status]?.label ?? activeInv.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary">
                      Fechamento: {formatDateBR(activeInv.closingDate)} · Vencimento:{" "}
                      {formatDateBR(activeInv.dueDate)}
                    </p>
                    <p className="text-xs text-text-secondary">
                      Total: <MoneyValue cents={activeInv.totalCents} /> · Pago:{" "}
                      <MoneyValue cents={activeInv.paidCents} />
                    </p>
                  </div>

                  {activeInv.remainingCents > 0 && !activeInv.id.startsWith("virtual-") ? (
                    <Button
                      onClick={() => {
                        setPayModal({
                          cardId: active.card.id,
                          invoiceId: activeInv.id,
                          remainingCents: activeInv.remainingCents,
                          referenceMonth: activeInv.referenceMonth,
                        });
                        setPayAmount((activeInv.remainingCents / 100).toFixed(2).replace(".", ","));
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Pagar fatura
                    </Button>
                  ) : activeInv.totalCents > 0 && activeInv.remainingCents === 0 ? (
                    <Badge tone="positive">Fatura quitada</Badge>
                  ) : null}
                </div>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="text-base font-semibold">
                Parcelamentos ativos ({active.activeInstallments.length})
              </h2>
              {active.activeInstallments.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  Nenhuma compra parcelada ativa neste cartão.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {active.activeInstallments.map((inst) => (
                    <div
                      key={inst.groupId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium">{inst.description}</p>
                        <p className="text-xs text-text-secondary">
                          Parcela {inst.paidOrCurrentCount}/{inst.installmentTotal} · Compra em{" "}
                          {formatDateBR(inst.firstDate)}
                        </p>
                      </div>
                      <div className="sm:text-right">
                        <p className="text-sm font-semibold">
                          <MoneyValue cents={inst.nextAmountCents} /> /mês
                        </p>
                        <p className="text-xs text-text-secondary">
                          Restam <MoneyValue cents={inst.remainingCents} />
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Adicionar cartão de crédito"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Nome do cartão" htmlFor="c-name">
            <Input
              id="c-name"
              placeholder="Ex.: Inter Black, Nubank Ultravioleta"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Instituição" htmlFor="c-inst">
              <Input
                id="c-inst"
                placeholder="Ex.: Banco Inter"
                value={cInst}
                onChange={(e) => setCInst(e.target.value)}
                required
              />
            </Field>
            <Field label="Últimos 4 dígitos" htmlFor="c-last4">
              <Input
                id="c-last4"
                maxLength={4}
                value={cLast4}
                onChange={(e) => setCLast4(e.target.value.replace(/\D/g, ""))}
                required
              />
            </Field>
          </div>
          <Field label="Limite total (R$)" htmlFor="c-limit">
            <Input
              id="c-limit"
              value={cLimit}
              onChange={(e) => setCLimit(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Dia fechamento" htmlFor="c-close">
              <Input
                id="c-close"
                type="number"
                min={1}
                max={31}
                value={cClosing}
                onChange={(e) => setCClosing(e.target.value)}
                required
              />
            </Field>
            <Field label="Dia vencimento" htmlFor="c-due">
              <Input
                id="c-due"
                type="number"
                min={1}
                max={31}
                value={cDue}
                onChange={(e) => setCDue(e.target.value)}
                required
              />
            </Field>
          </div>
          {formError && <p className="text-xs text-danger">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando..." : "Salvar cartão"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={payModal ? `Pagar fatura ${formatMonthShort(payModal.referenceMonth)}` : "Pagar fatura"}
        description="O valor será debitado da conta selecionada e liberará seu limite."
      >
        <form onSubmit={handlePay} className="space-y-4">
          <Field label="Conta para pagamento" htmlFor="pay-acc">
            <Select
              id="pay-acc"
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.institution})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Valor (R$)" htmlFor="pay-amt">
            <Input
              id="pay-amt"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayModal(null)}>
              Cancelar
            </Button>
            <Button type="submit">Confirmar pagamento</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingCardId)}
        onClose={() => setEditingCardId(null)}
        title="Editar cartão"
      >
        <form onSubmit={handleEditCard} className="space-y-4">
          <Field label="Nome do cartão" htmlFor="ec-name">
            <Input
              id="ec-name"
              value={eName}
              onChange={(e) => setEName(e.target.value)}
              required
            />
          </Field>
          <Field label="Instituição" htmlFor="ec-inst">
            <Input
              id="ec-inst"
              value={eInst}
              onChange={(e) => setEInst(e.target.value)}
              required
            />
          </Field>
          <Field label="Limite total (R$)" htmlFor="ec-limit">
            <Input
              id="ec-limit"
              value={eLimit}
              onChange={(e) => setELimit(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Dia fechamento" htmlFor="ec-close">
              <Input
                id="ec-close"
                type="number"
                min={1}
                max={31}
                value={eClosing}
                onChange={(e) => setEClosing(e.target.value)}
                required
              />
            </Field>
            <Field label="Dia vencimento" htmlFor="ec-due">
              <Input
                id="ec-due"
                type="number"
                min={1}
                max={31}
                value={eDue}
                onChange={(e) => setEDue(e.target.value)}
                required
              />
            </Field>
          </div>
          {editError && <p className="text-xs text-danger">{editError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingCardId(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={editSaving}>
              {editSaving ? "Salvando..." : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
