"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Link2, ShieldCheck, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card, Field, MoneyValue, Select, Skeleton } from "@/components/ui/primitives";
import { formatDateBR } from "@/lib/dates";
import type {
  AccountRecord,
  BankConnectionRecord,
  CreditCardRecord,
  ImportBatchRecord,
} from "@/server/storage/types";

interface PreviewItem {
  externalId: string;
  occurredAt: string;
  description: string;
  amountCents: number;
  type: "income" | "expense";
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  duplicate: boolean;
}

interface PreviewState {
  format: string;
  fileName: string;
  fileHashSha256: string;
  totalFound: number;
  newCount: number;
  duplicateCount: number;
  items: PreviewItem[];
}

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<BankConnectionRecord[]>([]);
  const [batches, setBatches] = useState<ImportBatchRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [pluggyConfigured, setPluggyConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const [targetType, setTargetType] = useState<"account" | "card">("account");
  const [targetId, setTargetId] = useState("");
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/connections");
      const json = await res.json();
      setConnections(json.data?.connections ?? []);
      setBatches(json.data?.importBatches ?? []);
      setAccounts(json.data?.accounts ?? []);
      setCards(json.data?.creditCards ?? []);
      setPluggyConfigured(Boolean(json.data?.integrations?.pluggyConfigured));
      if (!targetId && json.data?.accounts?.[0]) {
        setTargetId(json.data.accounts[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setImportErr(null);
    setImportMsg(null);
    setPreview(null);
    setWorking(true);
    try {
      const content = await file.text();
      const res = await fetch("/api/v1/imports/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, content }),
      });
      const json = await res.json();
      if (!res.ok) {
        setImportErr(json.error?.message ?? "Não foi possível ler o arquivo.");
        return;
      }
      setPreview(json.data);
    } catch {
      setImportErr("Erro ao enviar arquivo para pré-visualização.");
    } finally {
      setWorking(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || !targetId) return;
    const newItems = preview.items.filter((i) => !i.duplicate);
    if (newItems.length === 0) {
      setImportMsg("Todos os lançamentos deste arquivo já estavam importados.");
      return;
    }
    setWorking(true);
    setImportErr(null);
    try {
      const res = await fetch("/api/v1/imports/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: preview.fileName,
          fileHashSha256: preview.fileHashSha256,
          accountId: targetType === "account" ? targetId : null,
          creditCardId: targetType === "card" ? targetId : null,
          items: newItems.map((i) => ({
            externalId: i.externalId,
            occurredAt: i.occurredAt,
            description: i.description,
            amountCents: i.amountCents,
            type: i.type,
            categoryId: i.suggestedCategoryId,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setImportErr(json.error?.message ?? "Falha ao confirmar importação.");
        return;
      }
      setImportMsg(
        `Importação concluída: ${json.data.inserted} novos lançamentos adicionados, ${json.data.skipped} duplicados ignorados.`,
      );
      setPreview(null);
      await load();
    } finally {
      setWorking(false);
    }
  };

  return (
    <AppShell
      title="Conexões & OFX/CSV"
      subtitle="Integração híbrida: Open Finance Brasil (Pluggy) + importação gratuita de extratos"
      onDataChanged={load}
    >
      <div className="space-y-6">
        {/* Open Finance Pluggy */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-ai-soft)] text-accent-ai shrink-0">
                <Link2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">Open Finance Brasil (Pluggy)</h2>
                  <Badge tone={pluggyConfigured ? "positive" : "warning"}>
                    {pluggyConfigured ? "Configurado" : "Aguardando chaves"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-text-secondary max-w-2xl">
                  Arquitetura pronta para sincronizar contas, cartões e investimentos via fluxo oficial
                  regulado pelo Banco Central (sem senhas bancárias).
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              disabled={!pluggyConfigured}
              title={
                pluggyConfigured
                  ? "Conectar banco via Open Finance"
                  : "Adicione PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no .env.local"
              }
            >
              Conectar banco
            </Button>
          </div>
          {!pluggyConfigured && (
            <div className="rounded-lg border border-border-subtle bg-elevated px-3.5 py-2.5 text-xs text-text-secondary flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <span>
                Enquanto não configurar as credenciais Pluggy no <code>.env.local</code>, use o{" "}
                <strong>importador OFX/CSV abaixo (100% gratuito e sem API externa)</strong>.
              </span>
            </div>
          )}
        </Card>

        {/* Importador OFX/CSV */}
        <Card className="space-y-4">
          <div>
            <h2 className="text-base font-semibold">Importar extrato ou fatura (OFX / CSV)</h2>
            <p className="text-xs text-text-secondary">
              Aceita OFX padrão de bancos brasileiros (Nubank, Inter, Itaú, Bradesco, C6) e CSV com
              colunas Data, Descrição e Valor. Deduplicação automática evita lançamentos repetidos.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Importar para" htmlFor="imp-type">
              <Select
                id="imp-type"
                value={targetType}
                onChange={(e) => {
                  const next = e.target.value as "account" | "card";
                  setTargetType(next);
                  setTargetId(next === "account" ? (accounts[0]?.id ?? "") : (cards[0]?.id ?? ""));
                }}
              >
                <option value="account">Conta bancária</option>
                <option value="card">Cartão de crédito (fatura)</option>
              </Select>
            </Field>
            <Field label={targetType === "account" ? "Conta de destino" : "Cartão de destino"} htmlFor="imp-target">
              <Select
                id="imp-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
              >
                {targetType === "account"
                  ? accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.institution})</option>
                    ))
                  : cards.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
              </Select>
            </Field>
          </div>

          <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-elevated/60 px-6 py-8 text-center cursor-pointer hover:border-accent transition-colors">
            <Upload className="h-6 w-6 text-text-secondary mb-2" />
            <span className="text-sm font-medium">Clique para selecionar um arquivo .OFX ou .CSV</span>
            <span className="mt-1 text-xs text-text-secondary">
              Os dados são processados localmente com pré-visualização antes de salvar.
            </span>
            <input
              type="file"
              accept=".ofx,.qfx,.csv,text/csv"
              className="sr-only"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
          </label>

          {importErr && (
            <p className="rounded-lg border border-danger/30 bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-danger">
              {importErr}
            </p>
          )}
          {importMsg && (
            <p className="rounded-lg border border-accent/30 bg-[var(--accent-primary-soft)] px-3 py-2 text-xs text-accent flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {importMsg}
            </p>
          )}

          {preview && (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-elevated p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{preview.fileName}</p>
                  <p className="text-xs text-text-secondary">
                    {preview.totalFound} encontrado(s) ·{" "}
                    <span className="text-accent font-medium">{preview.newCount} novo(s)</span> ·{" "}
                    {preview.duplicateCount} duplicado(s)
                  </p>
                </div>
                <Button onClick={handleCommit} disabled={working || preview.newCount === 0 || !targetId}>
                  {working ? "Importando..." : `Confirmar ${preview.newCount} lançamento(s)`}
                </Button>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-border-subtle border-t border-border-subtle pt-2">
                {preview.items.slice(0, 50).map((item) => (
                  <div
                    key={item.externalId}
                    className={`flex items-center justify-between gap-3 py-2 text-xs ${
                      item.duplicate ? "opacity-50 line-through" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text-primary">{item.description}</p>
                      <p className="text-text-secondary">
                        {formatDateBR(item.occurredAt)}
                        {item.suggestedCategoryName ? ` · ${item.suggestedCategoryName}` : ""}
                        {item.duplicate ? " · Já importado" : ""}
                      </p>
                    </div>
                    <MoneyValue
                      cents={item.type === "income" ? item.amountCents : -item.amountCents}
                      signed={item.type === "income"}
                      className={item.type === "income" ? "text-accent font-semibold" : "font-semibold"}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Conexões & Histórico */}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="text-base font-semibold">Conexões ativas</h2>
            {loading ? (
              <Skeleton className="h-20" />
            ) : connections.length === 0 ? (
              <p className="text-sm text-text-secondary">Nenhuma conexão bancária registrada.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {connections.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium">{c.institutionName}</p>
                      <p className="text-xs text-text-secondary">Origem: {c.provider}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="positive">Ativa</Badge>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/v1/connections/${c.id}`, { method: "DELETE" });
                          load();
                        }}
                        aria-label={`Revogar conexão ${c.institutionName}`}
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

          <Card className="space-y-3">
            <h2 className="text-base font-semibold">Histórico de importações</h2>
            {batches.length === 0 ? (
              <p className="text-sm text-text-secondary">Nenhum arquivo importado ainda.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {batches.map((b) => (
                  <div key={b.id} className="py-3 text-xs">
                    <p className="font-medium text-text-primary">{b.fileName}</p>
                    <p className="text-text-secondary">
                      {b.importedCount} novo(s) · {b.skippedCount} ignorado(s)
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
