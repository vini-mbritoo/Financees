"use client";

import { useEffect, useState, type FormEvent } from "react";
import { todayISO } from "@/lib/dates";
import { parseBRLToCents } from "@/lib/money";
import { Button, Field, Input, Modal, Select } from "@/components/ui/primitives";

interface AccountOption {
  id: string;
  name: string;
  institution: string;
}

interface CardOption {
  id: string;
  name: string;
  institution: string;
}

interface CategoryOption {
  id: string;
  name: string;
  kind: string;
}

export function QuickTransactionModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [type, setType] = useState<"expense" | "income" | "transfer">("expense");
  const [target, setTarget] = useState<"account" | "card">("account");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState(todayISO());
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [creditCardId, setCreditCardId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [installments, setInstallments] = useState("1");

  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [cards, setCards] = useState<CardOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setWarning(null);
    Promise.all([
      fetch("/api/v1/accounts").then((r) => r.json()),
      fetch("/api/v1/cards").then((r) => r.json()),
      fetch("/api/v1/categories").then((r) => r.json()),
    ])
      .then(([accRes, cardRes, catRes]) => {
        const accs: AccountOption[] = accRes.data ?? [];
        const cs: CardOption[] = (cardRes.data?.cards ?? []).map(
          (x: { card: CardOption }) => x.card,
        );
        const cats: CategoryOption[] = catRes.data ?? [];
        setAccounts(accs);
        setCards(cs);
        setCategories(cats);
        if (!accountId && accs[0]) setAccountId(accs[0].id);
        if (!toAccountId && accs[1]) setToAccountId(accs[1].id);
        if (!creditCardId && cs[0]) setCreditCardId(cs[0].id);
      })
      .catch(() => setError("Não foi possível carregar suas contas e categorias."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const filteredCategories = categories.filter((c) =>
    type === "income" ? c.kind === "income" : c.kind === "expense",
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setWarning(null);
    const cents = parseBRLToCents(amount);
    if (!cents || cents <= 0) {
      setError("Informe um valor válido maior que zero (ex.: 149,90).");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type,
        amountCents: Math.abs(cents),
        description: description.trim(),
        occurredAt,
        accountId:
          type === "transfer" || target === "account" ? accountId || null : null,
        toAccountId: type === "transfer" ? toAccountId || null : null,
        creditCardId: type === "expense" && target === "card" ? creditCardId || null : null,
        categoryId: type === "transfer" ? null : categoryId || null,
        installments:
          type === "expense" && target === "card" ? Math.max(1, Number(installments) || 1) : 1,
      };
      const res = await fetch("/api/v1/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? "Não foi possível salvar o lançamento.");
        return;
      }
      if (json.data?.overLimitWarning) {
        setWarning("Lançamento salvo, mas este cartão ultrapassou o limite disponível.");
      }
      setDescription("");
      setAmount("");
      setInstallments("1");
      onCreated();
      if (!json.data?.overLimitWarning) {
        onClose();
      }
    } catch {
      setError("Erro de rede ao salvar lançamento.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo lançamento"
      description="Registre uma despesa, receita, transferência ou compra parcelada no cartão."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-elevated p-1">
          {(
            [
              ["expense", "Despesa"],
              ["income", "Receita"],
              ["transfer", "Transferência"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setType(val);
                if (val !== "expense") setTarget("account");
              }}
              className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                type === val
                  ? "bg-surface text-text-primary border border-border-subtle"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Valor (R$)" htmlFor="qtx-amount">
            <Input
              id="qtx-amount"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </Field>
          <Field label="Data" htmlFor="qtx-date">
            <Input
              id="qtx-date"
              type="date"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              required
            />
          </Field>
        </div>

        <Field label="Descrição" htmlFor="qtx-desc">
          <Input
            id="qtx-desc"
            placeholder="Ex.: Supermercado, Salário, Passagem aérea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </Field>

        {type === "expense" && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTarget("account")}
              className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                target === "account"
                  ? "border-accent bg-[var(--accent-primary-soft)] text-accent"
                  : "border-border-subtle bg-elevated text-text-secondary"
              }`}
            >
              Debitar de conta
            </button>
            <button
              type="button"
              onClick={() => setTarget("card")}
              className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                target === "card"
                  ? "border-accent-ai bg-[var(--accent-ai-soft)] text-accent-ai"
                  : "border-border-subtle bg-elevated text-text-secondary"
              }`}
            >
              Cartão de crédito
            </button>
          </div>
        )}

        {type === "transfer" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Conta origem" htmlFor="qtx-from">
              <Select
                id="qtx-from"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
              >
                <option value="">Selecione...</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.institution})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Conta destino" htmlFor="qtx-to">
              <Select
                id="qtx-to"
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                required
              >
                <option value="">Selecione...</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.institution})
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : target === "card" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Cartão" htmlFor="qtx-card">
              <Select
                id="qtx-card"
                value={creditCardId}
                onChange={(e) => setCreditCardId(e.target.value)}
                required
              >
                <option value="">Selecione...</option>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Parcelas" htmlFor="qtx-inst">
              <Select
                id="qtx-inst"
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
              >
                {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={String(n)}>
                    {n === 1 ? "À vista (1x)" : `${n}x`}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : (
          <Field label="Conta" htmlFor="qtx-acc">
            <Select
              id="qtx-acc"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              required
            >
              <option value="">Selecione...</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.institution})
                </option>
              ))}
            </Select>
          </Field>
        )}

        {type !== "transfer" && (
          <Field label="Categoria" htmlFor="qtx-cat">
            <Select
              id="qtx-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Sem categoria</option>
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {error && (
          <p className="rounded-lg border border-danger/30 bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-danger" role="alert">
            {error}
          </p>
        )}
        {warning && (
          <p className="rounded-lg border border-warning/30 bg-[var(--status-warning-soft)] px-3 py-2 text-xs text-warning" role="status">
            {warning}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Salvando..." : "Salvar lançamento"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
