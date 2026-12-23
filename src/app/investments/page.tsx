"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Pencil, PiggyBank, Plus, Trash2 } from "lucide-react";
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
import { ASSET_CLASS_LABELS } from "@/lib/format";
import { formatPercent, parseBRLToCents } from "@/lib/money";
import type { InvestmentsSummaryDTO } from "@/server/services/investments-service";
import type { InvestmentRecord } from "@/server/storage/types";

export default function InvestmentsPage() {
  const [data, setData] = useState<InvestmentsSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [assetClass, setAssetClass] = useState<InvestmentRecord["assetClass"]>("fixed_income");
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [ticker, setTicker] = useState("");
  const [invested, setInvested] = useState("");
  const [current, setCurrent] = useState("");
  const [liquidityDays, setLiquidityDays] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const [editingInv, setEditingInv] = useState<InvestmentRecord | null>(null);
  const [eName, setEName] = useState("");
  const [eInvested, setEInvested] = useState("");
  const [eCurrent, setECurrent] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const openEdit = (item: InvestmentRecord) => {
    setEditingInv(item);
    setEName(item.name);
    setEInvested((item.investedCents / 100).toFixed(2).replace(".", ","));
    setECurrent((item.currentValueCents / 100).toFixed(2).replace(".", ","));
    setEditError(null);
  };

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingInv) return;
    const invCents = parseBRLToCents(eInvested);
    const currCents = parseBRLToCents(eCurrent);
    if (invCents === null || currCents === null || invCents < 0 || currCents < 0) {
      setEditError("Informe valores válidos em reais.");
      return;
    }
    setEditError(null);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/v1/investments/${editingInv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: eName.trim(),
          investedCents: invCents,
          currentValueCents: currCents,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error?.message ?? "Erro ao atualizar ativo.");
        return;
      }
      setEditingInv(null);
      await load();
    } finally {
      setEditSaving(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/investments");
      const json = await res.json();
      setData(json.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const invCents = parseBRLToCents(invested);
    const currCents = parseBRLToCents(current);
    if (invCents === null || currCents === null || invCents < 0 || currCents < 0) {
      setError("Informe valores válidos em reais.");
      return;
    }
    const res = await fetch("/api/v1/investments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetClass,
        name,
        institution,
        ticker: ticker.trim() || null,
        investedCents: invCents,
        currentValueCents: currCents,
        liquidityDays: Number(liquidityDays) || 0,
      }),
    });
    if (!res.ok) {
      setError("Erro ao salvar investimento.");
      return;
    }
    setName("");
    setInstitution("");
    setTicker("");
    setInvested("");
    setCurrent("");
    setOpen(false);
    load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/v1/investments/${id}`, { method: "DELETE" });
    load();
  };

  return (
    <AppShell
      title="Investimentos & Fundos"
      subtitle="Patrimônio investido, alocação por classe, liquidez e rentabilidade"
      onDataChanged={load}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Valor atual</p>
              <p className="mt-0.5 text-lg font-semibold">
                <MoneyValue cents={data?.totalCurrentCents ?? 0} />
              </p>
            </Card>
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Total aplicado</p>
              <p className="mt-0.5 text-lg font-semibold text-text-secondary">
                <MoneyValue cents={data?.totalInvestedCents ?? 0} />
              </p>
            </Card>
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Rentabilidade</p>
              <p
                className={`mt-0.5 text-lg font-semibold ${
                  (data?.totalReturnCents ?? 0) >= 0 ? "text-accent" : "text-danger"
                }`}
              >
                <MoneyValue cents={data?.totalReturnCents ?? 0} signed />
              </p>
              <p className="text-[11px] text-text-secondary tabular-nums">
                {formatPercent(data?.totalReturnPct ?? 0, { signed: true })}
              </p>
            </Card>
            <Card className="py-3.5 px-4">
              <p className="text-[11px] text-text-secondary">Alta liquidez (D+0/D+1)</p>
              <p className="mt-0.5 text-lg font-semibold text-accent-ai">
                <MoneyValue cents={data?.highLiquidityCents ?? 0} />
              </p>
            </Card>
          </div>
          <Button onClick={() => setOpen(true)} size="lg">
            <Plus className="h-4 w-4" />
            Adicionar ativo
          </Button>
        </div>

        {loading ? (
          <Skeleton className="h-64" />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<PiggyBank className="h-6 w-6" />}
            title="Sua carteira está vazia"
            description="Cadastre CDBs, fundos, ações, FIIs ou ETFs para acompanhar alocação e rentabilidade consolidada."
            action={
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" />
                Cadastrar primeiro investimento
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="space-y-3">
                <h2 className="text-base font-semibold">Alocação por classe</h2>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.allocation}
                        dataKey="valueCents"
                        nameKey="label"
                        innerRadius={62}
                        outerRadius={92}
                        paddingAngle={2}
                      >
                        {data.allocation.map((entry) => (
                          <Cell key={entry.assetClass} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val) =>
                          `R$ ${(Number(val) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
                        }
                        contentStyle={{
                          background: "#191C22",
                          border: "1px solid #242832",
                          borderRadius: 8,
                          color: "#F3F5F8",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="space-y-3">
                <h2 className="text-base font-semibold">Detalhamento por classe</h2>
                <div className="space-y-3">
                  {data.allocation.map((row) => (
                    <div key={row.assetClass} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: row.color }}
                          />
                          {row.label}
                        </span>
                        <span className="tabular-nums text-text-secondary">
                          <MoneyValue cents={row.valueCents} className="text-text-primary font-medium" /> ·{" "}
                          {formatPercent(row.sharePct)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${row.sharePct}%`, backgroundColor: row.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border-subtle bg-elevated/60 text-xs text-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-medium">Ativo / Fundo</th>
                      <th className="px-4 py-3 font-medium hidden sm:table-cell">Classe</th>
                      <th className="px-4 py-3 font-medium hidden md:table-cell">Liquidez</th>
                      <th className="px-4 py-3 font-medium text-right">Aplicado</th>
                      <th className="px-4 py-3 font-medium text-right">Atual</th>
                      <th className="px-4 py-3 font-medium text-right">Retorno</th>
                      <th className="px-3 py-3 text-right">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {data.items.map((item) => {
                      const diff = item.currentValueCents - item.investedCents;
                      const pct =
                        item.investedCents > 0 ? (diff / item.investedCents) * 100 : 0;
                      return (
                        <tr key={item.id} className="hover:bg-elevated/40">
                          <td className="px-4 py-3">
                            <p className="font-medium">{item.name}</p>
                            <p className="text-xs text-text-secondary">
                              {item.institution}
                              {item.ticker ? ` · ${item.ticker}` : ""}
                            </p>
                          </td>
                          <td className="px-4 py-3 hidden sm:table-cell">
                            <Badge>{ASSET_CLASS_LABELS[item.assetClass] ?? item.assetClass}</Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-text-secondary hidden md:table-cell">
                            D+{item.liquidityDays}
                          </td>
                          <td className="px-4 py-3 text-right text-text-secondary">
                            <MoneyValue cents={item.investedCents} />
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            <MoneyValue cents={item.currentValueCents} />
                          </td>
                          <td
                            className={`px-4 py-3 text-right text-xs font-medium tabular-nums ${
                              diff >= 0 ? "text-accent" : "text-danger"
                            }`}
                          >
                            {formatPercent(pct, { signed: true })}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              aria-label={`Editar ${item.name}`}
                              className="rounded-md p-1.5 text-text-secondary hover:bg-elevated hover:text-text-primary cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              aria-label={`Remover ${item.name}`}
                              className="rounded-md p-1.5 text-text-secondary hover:bg-elevated hover:text-danger cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Adicionar investimento ou fundo">
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Classe do ativo" htmlFor="inv-class">
            <Select
              id="inv-class"
              value={assetClass}
              onChange={(e) => setAssetClass(e.target.value as InvestmentRecord["assetClass"])}
            >
              <option value="fixed_income">Renda Fixa (CDB, Tesouro, LCI/LCA)</option>
              <option value="fund">Fundos de Investimento</option>
              <option value="fii">FIIs (Fundos Imobiliários)</option>
              <option value="stock">Ações</option>
              <option value="etf">ETFs</option>
              <option value="crypto">Cripto</option>
              <option value="pension">Previdência</option>
              <option value="other">Outros</option>
            </Select>
          </Field>
          <Field label="Nome do ativo" htmlFor="inv-name">
            <Input
              id="inv-name"
              placeholder="Ex.: CDB 105% CDI, Fundo Macro FIM"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Instituição" htmlFor="inv-inst">
              <Input
                id="inv-inst"
                placeholder="Ex.: XP, Nubank, Inter"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                required
              />
            </Field>
            <Field label="Ticker (opcional)" htmlFor="inv-ticker">
              <Input
                id="inv-ticker"
                placeholder="Ex.: HGLG11"
                value={ticker}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Aplicado (R$)" htmlFor="inv-inv">
              <Input
                id="inv-inv"
                placeholder="1000,00"
                value={invested}
                onChange={(e) => setInvested(e.target.value)}
                required
              />
            </Field>
            <Field label="Atual (R$)" htmlFor="inv-curr">
              <Input
                id="inv-curr"
                placeholder="1080,00"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
              />
            </Field>
            <Field label="Liquidez (D+)" htmlFor="inv-liq">
              <Input
                id="inv-liq"
                type="number"
                min={0}
                value={liquidityDays}
                onChange={(e) => setLiquidityDays(e.target.value)}
              />
            </Field>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar ativo</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingInv)}
        onClose={() => setEditingInv(null)}
        title="Editar investimento"
      >
        <form onSubmit={handleEdit} className="space-y-4">
          <Field label="Nome do ativo" htmlFor="einv-name">
            <Input
              id="einv-name"
              value={eName}
              onChange={(e) => setEName(e.target.value)}
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Aplicado (R$)" htmlFor="einv-inv">
              <Input
                id="einv-inv"
                value={eInvested}
                onChange={(e) => setEInvested(e.target.value)}
                required
              />
            </Field>
            <Field label="Atual (R$)" htmlFor="einv-curr">
              <Input
                id="einv-curr"
                value={eCurrent}
                onChange={(e) => setECurrent(e.target.value)}
                required
              />
            </Field>
          </div>
          {editError && <p className="text-xs text-danger">{editError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingInv(null)}>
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
