"use client";

import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { X } from "lucide-react";
import { usePrivacy } from "@/components/providers";
import { formatBRL, formatCompactBRL } from "@/lib/money";

export function MoneyValue({
  cents,
  signed = false,
  compact = false,
  className = "",
}: {
  cents: number;
  signed?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { hidden } = usePrivacy();
  if (hidden) {
    return (
      <span
        className={`tabular-nums tracking-wider select-none ${className}`}
        aria-label="Valor ocultado pelo modo privacidade"
      >
        R$ •••••
      </span>
    );
  }
  return (
    <span className={`tabular-nums ${className}`}>
      {compact ? formatCompactBRL(cents) : formatBRL(cents, { signed })}
    </span>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "ai";

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap";
  const sizes = {
    sm: "px-3 py-1.5 text-xs min-h-[36px]",
    md: "px-4 py-2 text-sm min-h-[42px]",
    lg: "px-5 py-2.5 text-sm min-h-[46px]",
  };
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent text-accent-fg hover:opacity-90",
    secondary:
      "bg-elevated text-text-primary border border-border-subtle hover:border-text-secondary/40",
    ghost: "bg-transparent text-text-secondary hover:text-text-primary hover:bg-elevated",
    danger:
      "bg-[var(--status-danger-soft)] text-danger border border-danger/30 hover:bg-danger/20",
    ai: "bg-[var(--accent-ai-soft)] text-accent-ai border border-accent-ai/30 hover:bg-accent-ai/20",
  };

  return (
    <button
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-xl border border-border-subtle bg-surface p-5 ${className}`}
    >
      {children}
    </section>
  );
}

type BadgeTone = "default" | "positive" | "warning" | "danger" | "info" | "ai";

export function Badge({
  children,
  tone = "default",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    default: "bg-elevated text-text-secondary border-border-subtle",
    positive: "bg-[var(--accent-primary-soft)] text-accent border-accent/25",
    warning: "bg-[var(--status-warning-soft)] text-warning border-warning/25",
    danger: "bg-[var(--status-danger-soft)] text-danger border-danger/25",
    info: "bg-[var(--status-info-soft)] text-info border-info/25",
    ai: "bg-[var(--accent-ai-soft)] text-accent-ai border-accent-ai/25",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  error,
  children,
  htmlFor,
}: {
  label: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-text-secondary"
      >
        {label}
      </label>
      {children}
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-accent min-h-[42px] ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-text-primary focus:border-accent min-h-[42px] ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-border-subtle bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-text-primary">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs text-text-secondary">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-text-secondary hover:bg-elevated hover:text-text-primary min-h-[36px] min-w-[36px] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-surface px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-elevated text-text-secondary">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-text-primary">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-text-secondary">{description}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-5 w-full" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-elevated ${className}`}
      aria-hidden="true"
    />
  );
}
