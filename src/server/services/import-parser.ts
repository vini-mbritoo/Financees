import crypto from "node:crypto";
import { normalizeMerchant, slugifyCategoryHint } from "@/lib/format";
import { parseBRLToCents } from "@/lib/money";
import type { CategoryRecord } from "@/server/storage/types";

export interface ParsedStatementItem {
  externalId: string;
  occurredAt: string; // YYYY-MM-DD
  description: string;
  merchantNormalized: string;
  amountCents: number; // sempre positivo
  type: "income" | "expense";
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
}

function hashId(parts: string[]): string {
  return crypto
    .createHash("sha256")
    .update(parts.join("|"))
    .digest("hex")
    .slice(0, 24);
}

function normalizeDateToken(raw: string): string | null {
  const s = raw.trim();
  // YYYYMMDD (OFX)
  if (/^\d{8}/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  // DD/MM/YYYY ou DD-MM-YYYY
  const br = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (br) {
    return `${br[3]}-${br[2]}-${br[1]}`;
  }
  return null;
}

function extractOfxTag(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>([^<\\r\\n]+)`, "i");
  const m = block.match(re);
  return m ? m[1].trim() : null;
}

export function parseOFX(content: string, categories: CategoryRecord[]): ParsedStatementItem[] {
  const blocks = content.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? [];
  const items: ParsedStatementItem[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const amtRaw = extractOfxTag(block, "TRNAMT");
    const dtRaw = extractOfxTag(block, "DTPOSTED");
    const fitid = extractOfxTag(block, "FITID");
    const memo = extractOfxTag(block, "MEMO") ?? extractOfxTag(block, "NAME") ?? "Lançamento importado";

    if (!amtRaw || !dtRaw) continue;
    const occurredAt = normalizeDateToken(dtRaw);
    const signedCents = parseBRLToCents(amtRaw);
    if (!occurredAt || signedCents === null || signedCents === 0) continue;

    const type: "income" | "expense" = signedCents > 0 ? "income" : "expense";
    const hint = slugifyCategoryHint(memo);
    const matchedCat = hint
      ? categories.find((c) => c.name.toLowerCase() === hint.toLowerCase() && (type === "income" ? c.kind === "income" : c.kind === "expense"))
      : undefined;

    items.push({
      externalId: fitid
        ? `ofx:${fitid}`
        : `ofx:${hashId([occurredAt, String(signedCents), memo, String(i)])}`,
      occurredAt,
      description: memo.slice(0, 140),
      merchantNormalized: normalizeMerchant(memo),
      amountCents: Math.abs(signedCents),
      type,
      suggestedCategoryId: matchedCat?.id ?? null,
      suggestedCategoryName: matchedCat?.name ?? null,
    });
  }
  return items;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCSV(content: string, categories: CategoryRecord[]): ParsedStatementItem[] {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const delimiter = headerLine.split(";").length >= headerLine.split(",").length ? ";" : ",";
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase(),
  );

  const dateIdx = headers.findIndex((h) =>
    ["data", "date", "dt", "lancamento", "ocorrencia"].some((k) => h.includes(k)),
  );
  const descIdx = headers.findIndex((h) =>
    ["descricao", "description", "historico", "titulo", "estabelecimento", "nome", "memo"].some((k) =>
      h.includes(k),
    ),
  );
  const amountIdx = headers.findIndex((h) =>
    ["valor", "amount", "quantia", "total"].some((k) => h.includes(k)),
  );
  const idIdx = headers.findIndex((h) =>
    ["id", "identificador", "fitid", "codigo"].some((k) => h === k || h.includes("identificador")),
  );

  if (dateIdx < 0 || descIdx < 0 || amountIdx < 0) {
    throw new Error(
      "Cabeçalho CSV não reconhecido. Inclua colunas equivalentes a: Data, Descrição e Valor.",
    );
  }

  const items: ParsedStatementItem[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const rawDate = cols[dateIdx] ?? "";
    const rawDesc = cols[descIdx] ?? "";
    const rawAmt = cols[amountIdx] ?? "";
    if (!rawDate || !rawAmt) continue;

    const occurredAt = normalizeDateToken(rawDate);
    const signedCents = parseBRLToCents(rawAmt);
    if (!occurredAt || signedCents === null || signedCents === 0) continue;

    const description = (rawDesc || "Lançamento CSV").slice(0, 140);
    const type: "income" | "expense" = signedCents > 0 ? "income" : "expense";
    const hint = slugifyCategoryHint(description);
    const matchedCat = hint
      ? categories.find(
          (c) =>
            c.name.toLowerCase() === hint.toLowerCase() &&
            (type === "income" ? c.kind === "income" : c.kind === "expense"),
        )
      : undefined;
    const rawExt = idIdx >= 0 ? cols[idIdx] : "";

    items.push({
      externalId: rawExt
        ? `csv:${rawExt}`
        : `csv:${hashId([occurredAt, String(signedCents), description])}`,
      occurredAt,
      description,
      merchantNormalized: normalizeMerchant(description),
      amountCents: Math.abs(signedCents),
      type,
      suggestedCategoryId: matchedCat?.id ?? null,
      suggestedCategoryName: matchedCat?.name ?? null,
    });
  }
  return items;
}

export function parseStatementFile(
  fileName: string,
  content: string,
  categories: CategoryRecord[],
): { format: "ofx" | "csv"; items: ParsedStatementItem[]; fileHashSha256: string } {
  const fileHashSha256 = crypto.createHash("sha256").update(content).digest("hex");
  const lower = fileName.toLowerCase();
  const isOfx = lower.endsWith(".ofx") || lower.endsWith(".qfx") || content.includes("<STMTTRN>");

  if (isOfx) {
    return { format: "ofx", items: parseOFX(content, categories), fileHashSha256 };
  }
  return { format: "csv", items: parseCSV(content, categories), fileHashSha256 };
}
