"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Send, Sparkles, User } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import type { ChatMessageRecord, RichCard } from "@/server/storage/types";

const QUICK_PROMPTS = [
  "Como está meu patrimônio líquido hoje?",
  "Resumo dos cartões e próximas faturas",
  "Onde gastei mais neste mês?",
  "Quais são minhas assinaturas ativas?",
  "Tenho algum alerta ou cobrança duplicada?",
  "Simular 2400 em 10x",
];

function renderRichMarkdown(text: string) {
  // Renderização segura (sem dangerouslySetInnerHTML): apenas **negrito** e *itálico*
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return <span key={i}>{part}</span>;
  });
}

function RichCardView({ card }: { card: RichCard }) {
  const toneClass = (tone?: string) => {
    if (tone === "positive") return "text-accent";
    if (tone === "negative") return "text-danger";
    if (tone === "warning") return "text-warning";
    if (tone === "ai") return "text-accent-ai";
    return "text-text-primary";
  };

  return (
    <div className="rounded-xl border border-border-subtle bg-elevated p-4 space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
        {card.title}
      </p>

      {(card.type === "metrics" || card.type === "simulation") && card.items && (
        <div className="grid grid-cols-2 gap-3">
          {card.items.map((item, idx) => (
            <div key={idx} className="rounded-lg border border-border-subtle bg-surface p-3">
              <p className="text-[11px] text-text-secondary">{item.label}</p>
              <p className={`mt-0.5 text-sm font-semibold tabular-nums ${toneClass(item.tone)}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {card.type === "bar_list" && card.items && (
        <div className="space-y-2">
          {card.items.map((item, idx) => (
            <div key={idx} className="rounded-lg border border-border-subtle bg-surface p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-text-primary">{item.label}</span>
                <span className={`font-semibold tabular-nums shrink-0 ${toneClass(item.tone)}`}>
                  {item.value}
                </span>
              </div>
              {item.hint && <p className="mt-1 text-[11px] text-text-secondary">{item.hint}</p>}
            </div>
          ))}
        </div>
      )}

      {card.type === "table" && card.columns && card.rows && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-subtle text-text-secondary">
                {card.columns.map((col) => (
                  <th key={col} className="py-2 pr-3 font-medium">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {card.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2 pr-3 tabular-nums text-text-primary">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ChatContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [providerMode, setProviderMode] = useState<string>("local-analyst");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialSentRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/chat");
      const json = await res.json();
      if (res.ok && json.data) {
        setMessages(json.data.messages ?? []);
        setSessionId(json.data.activeSessionId ?? undefined);
        setProviderMode(json.data.providerMode ?? "local-analyst");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || sending) return;
      setSending(true);
      setError(null);
      setInput("");
      try {
        const res = await fetch("/api/v1/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: clean, sessionId }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error?.message ?? "Não foi possível processar sua pergunta.");
          return;
        }
        setSessionId(json.data.sessionId);
        setMessages((prev) => [
          ...prev,
          json.data.userMessage,
          json.data.assistantMessage,
        ]);
      } catch {
        setError("Falha de conexão com o Copiloto.");
      } finally {
        setSending(false);
      }
    },
    [sending, sessionId],
  );

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!loading && initialQuery && !initialSentRef.current) {
      initialSentRef.current = true;
      sendMessage(initialQuery);
    }
  }, [loading, initialQuery, sendMessage]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="mx-auto max-w-3xl flex flex-col gap-4 min-h-[calc(100vh-11rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="ai">
          <Sparkles className="h-3 w-3" />
          {providerMode === "gemini"
            ? "Gemini IA + Tools somente leitura"
            : "Motor analítico local sobre seus dados reais"}
        </Badge>
        <p className="text-[11px] text-text-secondary">
          Conteúdo informativo — não constitui recomendação de investimento (CVM).
        </p>
      </div>

      <Card className="flex-1 flex flex-col gap-4 p-4 sm:p-6 min-h-[420px]">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-3/4" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-ai-soft)] text-accent-ai">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-lg font-semibold">Converse com suas finanças</h2>
              <p className="text-sm text-text-secondary">
                Pergunte em linguagem natural sobre saldos, faturas futuras, assinaturas,
                investimentos ou simule uma compra parcelada.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="rounded-full border border-border-subtle bg-elevated px-3 py-1.5 text-xs text-text-secondary hover:border-accent-ai/40 hover:text-text-primary cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5 flex-1">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-ai-soft)] text-accent-ai">
                      <Sparkles className="h-4 w-4" />
                    </div>
                  )}
                  <div className={`max-w-[88%] space-y-3 ${isUser ? "items-end flex flex-col" : ""}`}>
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? "bg-elevated border border-border-subtle text-text-primary"
                          : "text-text-secondary"
                      }`}
                    >
                      {renderRichMarkdown(msg.content)}
                    </div>
                    {!isUser && msg.richCardsJson && msg.richCardsJson.length > 0 && (
                      <div className="space-y-3 w-full">
                        {msg.richCardsJson.map((card, i) => (
                          <RichCardView key={i} card={card} />
                        ))}
                      </div>
                    )}
                  </div>
                  {isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-elevated text-text-secondary">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })}
            {sending && (
              <div className="flex items-center gap-3 text-xs text-text-secondary">
                <Sparkles className="h-4 w-4 text-accent-ai animate-pulse" />
                Analisando suas contas, cartões e investimentos...
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </Card>

      {error && (
        <p className="rounded-lg border border-danger/30 bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-danger" role="alert">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte sobre faturas, gastos, investimentos ou simular compra..."
          aria-label="Mensagem para o Copiloto Financees"
          className="flex-1 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-accent-ai min-h-[48px]"
        />
        <Button type="submit" variant="ai" disabled={sending || !input.trim()} className="min-h-[48px] px-5">
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Enviar</span>
        </Button>
      </form>
    </div>
  );
}

export default function ChatPage() {
  return (
    <AppShell
      title="Copiloto IA"
      subtitle="Pergunte do seu jeito — respostas com seus números reais"
    >
      <Suspense fallback={<Skeleton className="h-96" />}>
        <ChatContent />
      </Suspense>
    </AppShell>
  );
}
