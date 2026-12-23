"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Link2, Pencil, RefreshCw, ShieldCheck, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card, Field, Input, Modal, MoneyValue, Select, Skeleton } from "@/components/ui/primitives";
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

  const [connectingBank, setConnectingBank] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [manualItemId, setManualItemId] = useState("");
  const [ofMsg, setOfMsg] = useState<string | null>(null);
  const [ofErr, setOfErr] = useState<string | null>(null);

  const [targetType, setTargetType] = useState<"account" | "card">("account");
  const [targetId, setTargetId] = useState("");
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const [editingConn, setEditingConn] = useState<BankConnectionRecord | null>(null);
  const [editConnName, setEditConnName] = useState("");
  const [editConnErr, setEditConnErr] = useState<string | null>(null);
  const [editConnSaving, setEditConnSaving] = useState(false);

  const handleRenameConnection = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingConn) return;
    const trimmed = editConnName.trim();
    if (trimmed.length < 2) {
      setEditConnErr("Informe ao menos 2 caracteres.");
      return;
    }
    setEditConnErr(null);
    setEditConnSaving(true);
    try {
      const res = await fetch(`/api/v1/connections/${editingConn.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionName: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditConnErr(json.error?.message ?? "Não foi possível renomear a conexão.");
        return;
      }
      setEditingConn(null);
      await load();
    } finally {
      setEditConnSaving(false);
    }
  };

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

  const runSync = useCallback(
    async (itemId: string, connectionId?: string) => {
      setSyncingId(connectionId ?? itemId);
      setOfErr(null);
      setOfMsg(null);
      try {
        const res = await fetch("/api/v1/open-finance/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemId }),
        });
        const json = await res.json();
        if (!res.ok) {
          setOfErr(json.error?.message ?? "Não foi possível sincronizar este banco.");
          return;
        }
        const d = json.data ?? {};
        setOfMsg(
          `Sincronização concluída: ${d.accountsSynced ?? 0} conta(s), ${d.cardsSynced ?? 0} cartão(ões), ${d.transactionsSynced ?? 0} novo(s) lançamento(s) e ${d.investmentsSynced ?? 0} investimento(s).`,
        );
        await load();
      } catch {
        setOfErr("Erro de conexão ao sincronizar dados bancários.");
      } finally {
        setSyncingId(null);
      }
    },
    [load],
  );

  const handleConnectBank = async () => {
    setConnectingBank(true);
    setOfErr(null);
    setOfMsg(null);
    try {
      const res = await fetch("/api/v1/open-finance/connect-token", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.data?.accessToken) {
        setOfErr(json.error?.message ?? "Não foi possível iniciar o Open Finance.");
        return;
      }
      const { PluggyConnect } = await import("pluggy-connect-sdk");
      const widget = new PluggyConnect({
        connectToken: json.data.accessToken as string,
        includeSandbox: true,
        language: "pt",
        theme: "dark",
        forceOauthInBrowser: true,
        onSuccess: async (payload: { item: { id: string } }) => {
          setConnectingBank(false);
          await runSync(payload.item.id);
        },
        onError: (err?: { message?: string; code?: string }) => {
          setConnectingBank(false);
          setOfErr(
            err?.message ||
              err?.code ||
              "Não foi possível concluir a autorização bancária.",
          );
        },
        onClose: () => {
          setConnectingBank(false);
        },
      });
      await widget.init();
    } catch {
      setConnectingBank(false);
      setOfErr("Erro ao abrir o conector Open Finance.");
    }
  };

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
                    {pluggyConfigured ? "Ativo" : "Aguardando chaves"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-text-secondary max-w-2xl">
                  Sincroniza automaticamente saldos, contas correntes, cartões de crédito,
                  lançamentos e investimentos sem pedir senha bancária.
                </p>
              </div>
            </div>
            <Button
              variant={pluggyConfigured ? "primary" : "secondary"}
              disabled={!pluggyConfigured || connectingBank}
              onClick={handleConnectBank}
              title={
                pluggyConfigured
                  ? "Abrir conector oficial Open Finance"
                  : "Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET nas variáveis de ambiente"
              }
            >
              {connectingBank ? "Abrindo..." : "Conectar banco"}
            </Button>
          </div>

          {ofErr && (
            <p className="rounded-lg border border-danger/30 bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-danger">
              {ofErr}
            </p>
          )}
          {ofMsg && (
            <p className="rounded-lg border border-accent/30 bg-[var(--accent-primary-soft)] px-3 py-2 text-xs text-accent flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {ofMsg}
            </p>
          )}

          {pluggyConfigured ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleaned = manualItemId.trim();
                if (!cleaned) return;
                await runSync(cleaned);
                setManualItemId("");
              }}
              className="rounded-lg border border-border-subtle bg-elevated p-3.5 space-y-2.5"
            >
              <div>
                <p className="text-xs font-medium text-text-primary">
                  Já conectou seu banco no Pluggy Passport?
                </p>
                <p className="text-[11px] text-text-secondary">
                  Ative <strong>Acesso via API</strong> em <strong>passport.pluggy.ai</strong>,
                  cole o <strong>Item ID</strong> do banco abaixo e clique em vincular para
                  puxar saldos, cartões, transações e investimentos automaticamente.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={manualItemId}
                  onChange={(e) => setManualItemId(e.target.value)}
                  placeholder="Cole o Item ID do banco conectado no passport.pluggy.ai"
                  aria-label="Item ID do Pluggy Passport"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={!manualItemId.trim() || syncingId !== null}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncingId !== null ? "animate-spin" : ""}`}
                  />
                  Vincular e sincronizar
                </Button>
              </div>
            </form>
          ) : (
            <div className="rounded-lg border border-border-subtle bg-elevated px-3.5 py-3 text-xs text-text-secondary space-y-1.5">
              <div className="flex items-center gap-2 font-medium text-text-primary">
                <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                Como ativar a sincronização automática em 3 passos:
              </div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Crie uma conta gratuita em <strong>dashboard.pluggy.ai</strong> e crie uma aplicação.</li>
                <li>Copie <code>Client ID</code> e <code>Client Secret</code> para <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> no <code>.env.local</code> e na Vercel.</li>
                <li>Recarregue esta página e clique em <strong>Conectar banco</strong> para vincular Nubank, Inter, Itaú, Bradesco, BTG e outros.</li>
              </ol>
            </div>
          )}
        </Card>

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
              Os dados são processados com pré-visualização antes de salvar.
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
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{c.institutionName}</p>
                      <p className="text-xs text-text-secondary">
                        Origem: {c.provider === "pluggy" ? "Open Finance" : c.provider}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {c.provider === "pluggy" && c.externalItemId && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={syncingId === c.id}
                          onClick={() => runSync(c.externalItemId!, c.id)}
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${syncingId === c.id ? "animate-spin" : ""}`} />
                          {syncingId === c.id ? "Sincronizando" : "Sincronizar"}
                        </Button>
                      )}
                      <Badge tone="positive">Ativa</Badge>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingConn(c);
                          setEditConnName(c.institutionName);
                          setEditConnErr(null);
                        }}
                        aria-label={`Renomear conexão ${c.institutionName}`}
                        className="p-1 text-text-secondary hover:text-text-primary cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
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

      <Modal
        open={Boolean(editingConn)}
        onClose={() => setEditingConn(null)}
        title="Renomear conexão"
      >
        <form onSubmit={handleRenameConnection} className="space-y-4">
          <Field label="Nome exibido" htmlFor="conn-rename">
            <Input
              id="conn-rename"
              value={editConnName}
              onChange={(e) => setEditConnName(e.target.value)}
              placeholder="Ex.: Nubank Principal"
              required
            />
          </Field>
          {editConnErr && <p className="text-xs text-danger">{editConnErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingConn(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={editConnSaving}>
              {editConnSaving ? "Salvando..." : "Salvar nome"}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
