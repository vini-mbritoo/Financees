export interface BankBrandTheme {
  key: string;
  label: string;
  monogram: string;
  gradient: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  textColor: string;
  isKnown: boolean;
}

const KNOWN_BRANDS: Array<{ pattern: RegExp; theme: BankBrandTheme }> = [
  {
    pattern: /nubank|\bnu pagamentos\b|\bnu\b|roxinho/,
    theme: {
      key: "nubank",
      label: "Nubank",
      monogram: "nu",
      gradient: "linear-gradient(135deg, #8A05BE 0%, #6E0AD6 55%, #4A078F 100%)",
      accentColor: "#820AD1",
      badgeBg: "#FFFFFF",
      badgeText: "#820AD1",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /banco inter|\binter\b/,
    theme: {
      key: "inter",
      label: "Banco Inter",
      monogram: "in",
      gradient: "linear-gradient(135deg, #FF7A00 0%, #EA580C 60%, #B83D00 100%)",
      accentColor: "#FF7A00",
      badgeBg: "#FFFFFF",
      badgeText: "#EA580C",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /itau|\biti\b/,
    theme: {
      key: "itau",
      label: "Itaú",
      monogram: "it",
      gradient: "linear-gradient(135deg, #EC7000 0%, #C75200 58%, #003399 100%)",
      accentColor: "#EC7000",
      badgeBg: "#FFFFFF",
      badgeText: "#EC7000",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /bradesco/,
    theme: {
      key: "bradesco",
      label: "Bradesco",
      monogram: "br",
      gradient: "linear-gradient(135deg, #CC092F 0%, #A30725 60%, #73041A 100%)",
      accentColor: "#CC092F",
      badgeBg: "#FFFFFF",
      badgeText: "#CC092F",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /santander/,
    theme: {
      key: "santander",
      label: "Santander",
      monogram: "sa",
      gradient: "linear-gradient(135deg, #EC0000 0%, #B80000 60%, #7F0000 100%)",
      accentColor: "#EC0000",
      badgeBg: "#FFFFFF",
      badgeText: "#CC0000",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /banco do brasil|\bbb\b/,
    theme: {
      key: "bb",
      label: "Banco do Brasil",
      monogram: "BB",
      gradient: "linear-gradient(135deg, #0038A8 0%, #002A80 65%, #001B54 100%)",
      accentColor: "#0038A8",
      badgeBg: "#FCFC30",
      badgeText: "#0038A8",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /caixa|\bcef\b/,
    theme: {
      key: "caixa",
      label: "Caixa",
      monogram: "CX",
      gradient: "linear-gradient(135deg, #005CA9 0%, #004380 65%, #002E59 100%)",
      accentColor: "#005CA9",
      badgeBg: "#FFFFFF",
      badgeText: "#005CA9",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /\bc6\b|c6 bank/,
    theme: {
      key: "c6",
      label: "C6 Bank",
      monogram: "C6",
      gradient: "linear-gradient(135deg, #27272A 0%, #18181B 60%, #09090B 100%)",
      accentColor: "#27272A",
      badgeBg: "#FFFFFF",
      badgeText: "#18181B",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /\bbtg\b/,
    theme: {
      key: "btg",
      label: "BTG Pactual",
      monogram: "BTG",
      gradient: "linear-gradient(135deg, #0A2540 0%, #061A30 60%, #020E1C 100%)",
      accentColor: "#0A2540",
      badgeBg: "#FFFFFF",
      badgeText: "#0A2540",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /\bxp\b|xp investimentos/,
    theme: {
      key: "xp",
      label: "XP",
      monogram: "XP",
      gradient: "linear-gradient(135deg, #202024 0%, #121214 60%, #050507 100%)",
      accentColor: "#FFC700",
      badgeBg: "#FFC700",
      badgeText: "#111111",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /mercado pago|mercadopago/,
    theme: {
      key: "mercadopago",
      label: "Mercado Pago",
      monogram: "MP",
      gradient: "linear-gradient(135deg, #009EE3 0%, #0077B6 60%, #005282 100%)",
      accentColor: "#009EE3",
      badgeBg: "#FFFFFF",
      badgeText: "#0077B6",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /picpay/,
    theme: {
      key: "picpay",
      label: "PicPay",
      monogram: "PP",
      gradient: "linear-gradient(135deg, #21C25E 0%, #169C49 60%, #0D6E33 100%)",
      accentColor: "#21C25E",
      badgeBg: "#FFFFFF",
      badgeText: "#169C49",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
  {
    pattern: /sicredi|sicoob/,
    theme: {
      key: "sicredi",
      label: "Sicredi",
      monogram: "SC",
      gradient: "linear-gradient(135deg, #2E8B22 0%, #1E6B15 60%, #12480C 100%)",
      accentColor: "#2E8B22",
      badgeBg: "#FFFFFF",
      badgeText: "#1E6B15",
      textColor: "#FFFFFF",
      isKnown: true,
    },
  },
];

function normalizeHint(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function detectBankBrand(...hints: Array<string | null | undefined>): BankBrandTheme {
  const validHints = hints
    .map((h) => (h ?? "").trim())
    .filter((h) => h.length > 0);
  const combined = normalizeHint(validHints.join(" "));

  for (const entry of KNOWN_BRANDS) {
    if (entry.pattern.test(combined)) {
      return entry.theme;
    }
  }

  const firstHint = validHints[0] ?? "";
  const alphaNum = firstHint.replace(/[^a-zA-Z0-9]/g, "");
  const monogram = alphaNum.length >= 2 ? alphaNum.slice(0, 2).toUpperCase() : "FI";

  return {
    key: "default",
    label: firstHint || "Conta",
    monogram,
    gradient: "linear-gradient(135deg, #1E293B 0%, #0F172A 65%, #090E1A 100%)",
    accentColor: "#34D399",
    badgeBg: "#FFFFFF",
    badgeText: "#0F172A",
    textColor: "#FFFFFF",
    isKnown: false,
  };
}

export function formatRelativeTimePT(iso: string | null | undefined): string {
  if (!iso) return "Manual";
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "Manual";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "agora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "há 1 dia";
  return `há ${diffDays} dias`;
}
