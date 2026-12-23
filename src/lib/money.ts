/**
 * Utilitários monetários estritamente em centavos inteiros (ADR-01).
 * Nunca usar float para cálculos financeiros persistidos.
 */

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

export function assertSafeCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents);
}

export function formatBRL(cents: number, opts?: { signed?: boolean }): string {
  const safe = assertSafeCents(cents);
  const abs = Math.abs(safe);
  const formatted = brlFormatter.format(abs / 100);
  if (safe < 0) return `-${formatted}`;
  if (opts?.signed && safe > 0) return `+${formatted}`;
  return formatted;
}

export function formatCompactBRL(cents: number): string {
  const safe = assertSafeCents(cents);
  const formatted = brlCompactFormatter.format(Math.abs(safe) / 100);
  return safe < 0 ? `-${formatted}` : formatted;
}

/**
 * Converte strings em formato BR ("1.234,56", "-R$ 42,90") ou US ("1234.56")
 * para centavos inteiros. Retorna null se inválido.
 */
export function parseBRLToCents(input: string | number): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  const raw = input.trim().replace(/\s+/g, "").replace(/R\$/gi, "");
  if (!raw) return null;

  const isNegative = raw.startsWith("-") || raw.startsWith("(") && raw.endsWith(")");
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  let normalized = cleaned;
  if (lastComma > lastDot) {
    // Formato brasileiro: 1.234,56
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma !== -1) {
    // Formato americano: 1,234.56
    normalized = cleaned.replace(/,/g, "");
  } else if (lastComma !== -1 && lastDot === -1) {
    // Só vírgula: 42,90 ou 42,9
    normalized = cleaned.replace(",", ".");
  } else if (lastDot !== -1 && lastComma === -1) {
    // Se tiver mais de um ponto, são separadores de milhar (ex: 1.234.567)
    const dots = (cleaned.match(/\./g) ?? []).length;
    if (dots > 1) {
      normalized = cleaned.replace(/\./g, "");
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;

  const cents = Math.round(parsed * 100);
  return isNegative ? -Math.abs(cents) : Math.abs(cents);
}

/**
 * Divide um valor em centavos em N parcelas exatas, jogando o resto na 1ª parcela.
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  const safeTotal = Math.abs(assertSafeCents(totalCents));
  const safeCount = Math.max(1, Math.min(48, Math.floor(count)));
  const base = Math.floor(safeTotal / safeCount);
  const remainder = safeTotal - base * safeCount;
  return Array.from({ length: safeCount }, (_, i) => (i === 0 ? base + remainder : base));
}

export function percentOf(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function formatPercent(value: number, opts?: { signed?: boolean }): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = `${Math.abs(safe).toFixed(1).replace(".", ",")}%`;
  if (safe < 0) return `-${formatted}`;
  if (opts?.signed && safe > 0) return `+${formatted}`;
  return formatted;
}
