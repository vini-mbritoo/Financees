import type { CategoryRecord } from "./types";

const BASE_TIME = "2026-01-01T00:00:00.000Z";

export const DEFAULT_SYSTEM_CATEGORIES: CategoryRecord[] = [
  { id: "10000000-0000-4000-8000-000000000001", userId: null, name: "Salário", kind: "income", icon: "briefcase", color: "#34D399", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000002", userId: null, name: "Freelance / Extra", kind: "income", icon: "sparkles", color: "#2DD4BF", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000003", userId: null, name: "Rendimentos", kind: "income", icon: "trending-up", color: "#D4B475", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000010", userId: null, name: "Alimentação", kind: "expense", icon: "utensils", color: "#F59E0B", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000011", userId: null, name: "Mercado", kind: "expense", icon: "shopping-cart", color: "#FB923C", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000012", userId: null, name: "Moradia", kind: "expense", icon: "home", color: "#60A5FA", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000013", userId: null, name: "Transporte", kind: "expense", icon: "car", color: "#38BDF8", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000014", userId: null, name: "Saúde", kind: "expense", icon: "heart-pulse", color: "#F87171", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000015", userId: null, name: "Assinaturas", kind: "expense", icon: "repeat", color: "#D4B475", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000016", userId: null, name: "Lazer", kind: "expense", icon: "gamepad-2", color: "#A3E635", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000017", userId: null, name: "Educação", kind: "expense", icon: "graduation-cap", color: "#818CF8", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000018", userId: null, name: "Compras", kind: "expense", icon: "shopping-bag", color: "#F472B6", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000019", userId: null, name: "Outros", kind: "expense", icon: "tag", color: "#9BA3B4", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000020", userId: null, name: "Transferência", kind: "transfer", icon: "arrow-left-right", color: "#9BA3B4", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000021", userId: null, name: "Pagamento de Fatura", kind: "transfer", icon: "credit-card", color: "#60A5FA", createdAt: BASE_TIME },
  { id: "10000000-0000-4000-8000-000000000022", userId: null, name: "Investimentos", kind: "investment", icon: "piggy-bank", color: "#34D399", createdAt: BASE_TIME },
];
