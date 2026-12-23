"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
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
import { ACCOUNT_TYPE_LABELS } from "@/lib/format";
import { parseBRLToCents } from "@/lib/money";
import type { AccountRecord } from "@/server/storage/types";

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [type, setType] = useState<AccountRecord["type"]>("checking");
  const [balance, setBalance] = useState("0,00");
  const [includeInNetWorth, setIncludeInNetWorth] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingAcc, setEditingAcc] = useState<AccountRecord | null>(null);
  const [eName, setEName] = useState("");
  const [eInst, setEInst] = useState("");
  const [eBalance, setEBalance] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const openEdit = (acc: AccountRecord) => {
    setEditingAcc(acc);
    setEName(acc.name);
    setEInst(acc.institution);
    setEBalance((acc.balanceCents / 100).toFixed(2).replace(".", ","));
    setEditError(null);
  };

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAcc) return;
    const cents = parseBRLToCents(eBalance);
    if (cents === null) {
      setEditError("Saldo inválido.");
      return;
    }
    setEditError(null);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/v1/accounts/${editingAcc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: eName.trim(),
          institution: eInst.trim(),
          balanceCents: cents,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error?.message ?? "Erro ao atualizar conta.");
        return;
      }
      setEditingAcc(null);
      await load();
    } finally {
      setEditSaving(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/accounts");
      const json = await res.json();
      setAccounts(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totalIncluded = accounts
    .filter((a) => a.includeInNetWorth)
    .reduce((s, a) => s + a.balanceCents, 0);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cents = parseBRLToCents(balance);
    if (cents === null) {
      setError("Saldo inicial inválido.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v1/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          institution,
          type,
          balanceCents: cents,
          includeInNetWorth,
          color: "#34D399",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? "Erro ao criar conta.");
        return;
      }
      setName("");
      setInstitution("");
      setBalance("0,00");
      setOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleInclude = async (acc: AccountRecord) => {
    await fetch(`/api/v1/accounts/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ includeInNetWorth: !acc.includeInNetWorth }),
    });
    load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/v1/accounts/${id}`, { method: "DELETE" });
    load();
  };

  return (
    <AppShell
      title="Contas"
      subtitle="Saldos consolidados de contas correntes, poupanças, carteiras e corretoras"
      onDataChanged={load}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Card className="flex-1 py-4">
            <p className="text-xs text-text-secondary">Saldo somado no patrimônio</p>
            <p className="mt-1 text-2xl font-semibold">
              <MoneyValue cents={totalIncluded} />
            </p>
          </Card>
          <Button onClick={() => setOpen(true)} size="lg">
            <Plus className="h-4 w-4" />
            Adicionar conta
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
          </div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-6 w-6" />}
            title="Nenhuma conta cadastrada"
            description="Adicione suas contas bancárias ou carteiras para acompanhar seu saldo consolidado."
            action={
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" />
                Cadastrar primeira conta
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((acc) => (
              <Card key={acc.id} className="flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{acc.name}</p>
                    <p className="text-xs text-text-secondary">
                      {acc.institution} · {ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(acc)}
                      aria-label={`Editar conta ${acc.name}`}
                      className="rounded-md p-1.5 text-text-secondary hover:bg-elevated hover:text-text-primary cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(acc.id)}
                      aria-label={`Excluir conta ${acc.name}`}
                      className="rounded-md p-1.5 text-text-secondary hover:bg-elevated hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-2xl font-semibold">
                    <MoneyValue cents={acc.balanceCents} />
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
                  <Badge tone={acc.includeInNetWorth ? "positive" : "default"}>
                    {acc.includeInNetWorth ? "Soma no patrimônio" : "Fora da soma"}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => handleToggleInclude(acc)}
                    className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    {acc.includeInNetWorth ? "Ocultar da soma" : "Incluir"}
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nova conta bancária"
        description="Nunca pedimos senha bancária — apenas o nome e saldo para consolidar seu patrimônio."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Nome da conta" htmlFor="acc-name">
            <Input
              id="acc-name"
              placeholder="Ex.: Conta Corrente Principal"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <Field label="Instituição" htmlFor="acc-inst">
            <Input
              id="acc-inst"
              placeholder="Ex.: Nubank, Inter, Itaú, XP"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo" htmlFor="acc-type">
              <Select
                id="acc-type"
                value={type}
                onChange={(e) => setType(e.target.value as AccountRecord["type"])}
              >
                <option value="checking">Conta Corrente</option>
                <option value="savings">Poupança</option>
                <option value="wallet">Carteira</option>
                <option value="brokerage">Corretora</option>
              </Select>
            </Field>
            <Field label="Saldo atual (R$)" htmlFor="acc-balance">
              <Input
                id="acc-balance"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                required
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={includeInNetWorth}
              onChange={(e) => setIncludeInNetWorth(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            Incluir no cálculo do patrimônio líquido consolidado
          </label>
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando..." : "Salvar conta"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingAcc)}
        onClose={() => setEditingAcc(null)}
        title="Editar conta"
      >
        <form onSubmit={handleEdit} className="space-y-4">
          <Field label="Nome da conta" htmlFor="eacc-name">
            <Input
              id="eacc-name"
              value={eName}
              onChange={(e) => setEName(e.target.value)}
              required
            />
          </Field>
          <Field label="Instituição" htmlFor="eacc-inst">
            <Input
              id="eacc-inst"
              value={eInst}
              onChange={(e) => setEInst(e.target.value)}
              required
            />
          </Field>
          <Field label="Saldo atual (R$)" htmlFor="eacc-balance">
            <Input
              id="eacc-balance"
              value={eBalance}
              onChange={(e) => setEBalance(e.target.value)}
              required
            />
          </Field>
          {editError && <p className="text-xs text-danger">{editError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingAcc(null)}>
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
