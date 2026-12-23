"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, Search, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  MoneyValue,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { formatDateBR } from "@/lib/dates";
import type {
  AccountRecord,
  CategoryRecord,
  CreditCardRecord,
  TransactionRecord,
} from "@/server/storage/types";

export default function TransactionsPage() {
  const [txs, setTxs] = useState<TransactionRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (monthFilter) params.set("month", monthFilter);
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/v1/transactions?${params.toString()}`);
      const json = await res.json();
      setTxs(json.data?.transactions ?? []);
      setAccounts(json.data?.accounts ?? []);
      setCards(json.data?.creditCards ?? []);
      setCategories(json.data?.categories ?? []);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, monthFilter, query]);

  useEffect(() => {
    const timer = setTimeout(load, 180);
    return () => clearTimeout(timer);
  }, [load]);

  const handleDelete = async (id: string) => {
    await fetch(`/api/v1/transactions/${id}`, { method: "DELETE" });
    load();
  };

  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const cardMap = new Map(cards.map((c) => [c.id, c.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const hasFilters = Boolean(query.trim() || typeFilter !== "all" || monthFilter);

  return (
    <AppShell
      title="Lançamentos"
      subtitle="Extrato unificado de contas bancárias, cartões e importações"
      onDataChanged={load}
    >
      <div className="space-y-5">
        <Card className="p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por descrição ou estabelecimento..."
                aria-label="Buscar lançamentos"
                className="pl-9"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filtrar por tipo"
            >
              <option value="all">Todos os tipos</option>
              <option value="expense">Despesas</option>
              <option value="income">Receitas</option>
              <option value="transfer">Transferências</option>
              <option value="invoice_payment">Pagamentos de fatura</option>
            </Select>
            <Input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filtrar por mês"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
            <span>{txs.length} lançamento(s) encontrado(s)</span>
            <div className="flex items-center gap-3">
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setTypeFilter("all");
                    setMonthFilter("");
                  }}
                  className="text-accent hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
              <Link href="/connections" className="inline-flex items-center gap-1 text-text-primary hover:underline">
                <Upload className="h-3.5 w-3.5" />
                Importar OFX/CSV
              </Link>
            </div>
          </div>
        </Card>

        {loading ? (
          <Skeleton className="h-64" />
        ) : txs.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight className="h-6 w-6" />}
            title={hasFilters ? "Nenhum resultado com esses filtros" : "Nenhum lançamento registrado"}
            description={
              hasFilters
                ? "Ajuste a busca ou limpe os filtros para ver todos os lançamentos."
                : "Use o botão '+ Novo lançamento' no topo ou importe um extrato OFX/CSV."
            }
            action={
              hasFilters ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setTypeFilter("all");
                    setMonthFilter("");
                  }}
                >
                  Limpar filtros
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-elevated/60 text-xs text-text-secondary">
                  <tr>
                    <th className="px-4 py-3 font-medium">Data</th>
                    <th className="px-4 py-3 font-medium">Descrição</th>
                    <th className="px-4 py-3 font-medium hidden sm:table-cell">Origem</th>
                    <th className="px-4 py-3 font-medium hidden md:table-cell">Categoria</th>
                    <th className="px-4 py-3 font-medium text-right">Valor</th>
                    <th className="px-3 py-3 text-right">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {txs.map((tx) => {
                    const isIncome = tx.type === "income";
                    const isNeutral = tx.type === "transfer" || tx.type === "invoice_payment";
                    const origin = tx.creditCardId
                      ? cardMap.get(tx.creditCardId) ?? "Cartão"
                      : tx.accountId
                        ? accMap.get(tx.accountId) ?? "Conta"
                        : "—";
                    return (
                      <tr key={tx.id} className="hover:bg-elevated/40">
                        <td className="px-4 py-3 text-xs text-text-secondary tabular-nums whitespace-nowrap">
                          {formatDateBR(tx.occurredAt)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-text-primary">{tx.description}</p>
                          <div className="mt-0.5 flex flex-wrap gap-1.5">
                            {tx.source === "ofx_csv" && <Badge tone="info">OFX/CSV</Badge>}
                            {tx.source === "pluggy" && <Badge tone="ai">Open Finance</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-text-secondary hidden sm:table-cell">
                          {origin}
                        </td>
                        <td className="px-4 py-3 text-xs text-text-secondary hidden md:table-cell">
                          {tx.categoryId ? catMap.get(tx.categoryId) ?? "Outros" : "Geral"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                            isIncome
                              ? "text-accent"
                              : isNeutral
                                ? "text-text-secondary"
                                : "text-text-primary"
                          }`}
                        >
                          <MoneyValue
                            cents={isIncome || isNeutral ? tx.amountCents : -tx.amountCents}
                            signed={isIncome}
                          />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(tx.id)}
                            aria-label={`Excluir lançamento ${tx.description}`}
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
        )}
      </div>
    </AppShell>
  );
}
