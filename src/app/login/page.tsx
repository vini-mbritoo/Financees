"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Sparkles, Lock } from "lucide-react";
import { Badge, Button, Field, Input } from "@/components/ui/primitives";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptPrivacy, setAcceptPrivacy] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [authModeInfo, setAuthModeInfo] = useState<string>("local");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "email_confirmation_failed") {
      setError(
        "O link de confirmação expirou ou já foi usado. Tente fazer login ou criar a conta novamente.",
      );
    }
    fetch("/api/v1/auth/me")
      .then((r) => r.json())
      .then((j) => {
        if (j.data?.user) {
          router.replace("/dashboard");
          return;
        }
        if (j.data?.integrations?.supabase) {
          setAuthModeInfo("supabase");
        } else {
          setAuthModeInfo("local");
        }
      })
      .catch(() => {});
  }, [router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/v1/auth/login" : "/api/v1/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { fullName, email, password, acceptPrivacy };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? "Não foi possível autenticar.");
        return;
      }
      if (json.data?.needsEmailConfirmation) {
        setInfoMessage(
          "Conta criada! Verifique sua caixa de entrada para confirmar o e-mail e depois faça login.",
        );
        setMode("login");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Falha de conexão ao autenticar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary grid lg:grid-cols-2">

      <div className="hidden lg:flex flex-col justify-between border-r border-border-subtle bg-surface p-12">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-elevated border border-border-subtle">
            <span className="text-lg font-bold text-accent">F</span>
          </div>
          <span className="text-xl font-bold tracking-tight">Financees</span>
          <span className="h-2 w-2 rounded-full bg-accent-ai" aria-hidden="true" />
        </div>

        <div className="max-w-md space-y-6">
          <Badge tone="ai">
            <Sparkles className="h-3 w-3" />
            Inteligência financeira conversacional
          </Badge>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Suas contas, cartões, faturas e fundos em uma única conversa clara.
          </h1>
          <p className="text-base leading-relaxed text-text-secondary">
            Centralize extratos OFX/CSV ou Open Finance, antecipe compras parceladas,
            encontre cobranças duplicadas e pergunte ao Copiloto sobre seu dinheiro real.
          </p>
          <div className="space-y-3 pt-2 text-sm text-text-secondary">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
              <span>Nunca solicitamos senhas bancárias. Valores sempre em centavos exatos.</span>
            </div>
            <div className="flex items-center gap-3">
              <Lock className="h-4 w-4 text-accent-ai shrink-0" />
              <span>Seus dados ficam isolados por usuário, com exportação e exclusão LGPD.</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-text-secondary">
          Financees · Controle pessoal preparado para escalar com segurança (PostgreSQL + RLS).
        </p>
      </div>

      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-elevated border border-border-subtle">
              <span className="text-base font-bold text-accent">F</span>
            </div>
            <span className="text-lg font-bold tracking-tight">Financees</span>
            <span className="h-1.5 w-1.5 rounded-full bg-accent-ai" aria-hidden="true" />
          </div>

          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              {mode === "login" ? "Entrar na sua conta" : "Criar conta no Financees"}
            </h2>
            <p className="mt-1.5 text-sm text-text-secondary">
              {authModeInfo === "supabase"
                ? "Conectado ao seu projeto Supabase dedicado."
                : "Modo local ativo (dados salvos localmente até conectar seu novo Supabase)."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-elevated p-1 border border-border-subtle">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-md py-2 text-sm font-medium cursor-pointer transition-colors ${
                mode === "login"
                  ? "bg-surface text-text-primary border border-border-subtle"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-md py-2 text-sm font-medium cursor-pointer transition-colors ${
                mode === "register"
                  ? "bg-surface text-text-primary border border-border-subtle"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Criar conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <Field label="Seu nome" htmlFor="auth-name">
                <Input
                  id="auth-name"
                  autoComplete="name"
                  placeholder="Ex.: Vini"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </Field>
            )}

            <Field label="E-mail" htmlFor="auth-email">
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>

            <Field label="Senha" htmlFor="auth-password">
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "register" ? "Mínimo 8 caracteres" : "Sua senha"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === "register" ? 8 : 1}
                required
              />
            </Field>

            {mode === "register" && (
              <label className="flex items-start gap-2.5 text-xs text-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptPrivacy}
                  onChange={(e) => setAcceptPrivacy(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>
                  Li e concordo com o tratamento mínimo dos meus dados financeiros para
                  organização pessoal, podendo exportá-los ou excluí-los a qualquer momento.
                </span>
              </label>
            )}

            {infoMessage && (
              <p
                className="rounded-lg border border-accent/30 bg-[var(--accent-primary-soft)] px-3 py-2 text-xs text-accent"
                role="status"
              >
                {infoMessage}
              </p>
            )}

            {error && (
              <p
                className="rounded-lg border border-danger/30 bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-danger"
                role="alert"
              >
                {error}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading
                ? "Aguarde..."
                : mode === "login"
                  ? "Acessar painel"
                  : "Criar conta e começar"}
            </Button>
          </form>

          <p className="text-xs text-text-secondary text-center">
            Análises informativas — o Financees não substitui recomendação profissional de investimentos.
          </p>
        </div>
      </div>
    </div>
  );
}
