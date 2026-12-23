"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Download, Moon, ShieldCheck, Sun, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { usePrivacy, useTheme } from "@/components/providers";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface AuthInfo {
  user: { id: string; email: string; fullName: string; authMode: string } | null;
  integrations: {
    supabase: boolean;
    database: boolean;
    localMode: boolean;
    gemini: boolean;
    pluggy: boolean;
  };
}

export default function SettingsPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { hidden, toggleHidden } = usePrivacy();
  const [info, setInfo] = useState<AuthInfo | null>(null);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [deleteErr, setDeleteErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((r) => r.json())
      .then((j) => setInfo(j.data))
      .catch(() => {});
  }, []);

  const handleDeleteAccount = async () => {
    setDeleteErr(null);
    if (confirmDelete !== "EXCLUIR") {
      setDeleteErr('Digite exatamente "EXCLUIR" para confirmar.');
      return;
    }
    const res = await fetch("/api/v1/settings/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmText: "EXCLUIR" }),
    });
    if (!res.ok) {
      setDeleteErr("Não foi possível excluir a conta.");
      return;
    }
    router.push("/login");
    router.refresh();
  };

  return (
    <AppShell
      title="Configurações"
      subtitle="Preferências, integrações, privacidade e portabilidade de dados (LGPD)"
      userEmail={info?.user?.email}
    >
      <div className="space-y-6 max-w-3xl">
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Aparência e privacidade</h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Tema da interface</p>
              <p className="text-xs text-text-secondary">
                {theme === "dark" ? "Obsidian Ledger (escuro)" : "Porcelain Paper (claro)"}
              </p>
            </div>
            <Button variant="secondary" onClick={toggleTheme}>
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              Alternar tema
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
            <div>
              <p className="text-sm font-medium">Modo privacidade</p>
              <p className="text-xs text-text-secondary">
                Oculta todos os valores monetários em tela para uso em público.
              </p>
            </div>
            <Button variant="secondary" onClick={toggleHidden}>
              {hidden ? "Mostrar valores" : "Ocultar valores"}
            </Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <h2 className="text-base font-semibold">Status das integrações</h2>
          </div>
          <div className="divide-y divide-border-subtle text-sm">
            {[
              [
                "Supabase Auth & PostgreSQL (novo projeto separado)",
                Boolean(info?.integrations.supabase && info?.integrations.database),
                "Atualmente em modo local até configurar .env.local",
              ],
              [
                "Copiloto IA (Google Gemini)",
                Boolean(info?.integrations.gemini),
                "Sem chave, usa motor analítico local sobre seus dados",
              ],
              [
                "Open Finance Brasil (Pluggy)",
                Boolean(info?.integrations.pluggy),
                "Sem chave, use importação gratuita OFX/CSV",
              ],
            ].map(([label, ok, hint]) => (
              <div key={String(label)} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{label}</p>
                  {!ok && <p className="text-xs text-text-secondary">{hint}</p>}
                </div>
                <Badge tone={ok ? "positive" : "warning"}>
                  {ok ? "Conectado" : "Modo local"}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-base font-semibold">Exportação e portabilidade (LGPD)</h2>
          <p className="text-xs text-text-secondary">
            Baixe uma cópia completa dos seus dados financeiros a qualquer momento.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="/api/v1/settings/export?format=json"
              className="inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors px-4 py-2 text-sm min-h-[42px] bg-elevated text-text-primary border border-border-subtle hover:border-text-secondary/40"
            >
              <Download className="h-4 w-4" />
              Exportar JSON completo
            </a>
            <a
              href="/api/v1/settings/export?format=csv"
              className="inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors px-4 py-2 text-sm min-h-[42px] bg-elevated text-text-primary border border-border-subtle hover:border-text-secondary/40"
            >
              <Download className="h-4 w-4" />
              Exportar transações CSV
            </a>
          </div>
        </Card>

        <Card className="space-y-3 border-danger/30">
          <h2 className="text-base font-semibold text-danger">Excluir conta e dados</h2>
          <p className="text-xs text-text-secondary">
            Remove definitivamente todas as contas, lançamentos, cartões, faturas, investimentos e
            conversas vinculadas ao seu usuário. Esta ação não pode ser desfeita.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              placeholder='Digite EXCLUIR para confirmar'
              value={confirmDelete}
              onChange={(e) => setConfirmDelete(e.target.value)}
              aria-label="Confirmar exclusão digitando EXCLUIR"
            />
            <Button variant="danger" onClick={handleDeleteAccount}>
              <Trash2 className="h-4 w-4" />
              Excluir conta
            </Button>
          </div>
          {deleteErr && <p className="text-xs text-danger">{deleteErr}</p>}
        </Card>
      </div>
    </AppShell>
  );
}
