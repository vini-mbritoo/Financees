export function normalizeMerchant(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(pag\*|mp\*|mercadopago\*|picpay\*|paypal\*|pix|compra|cartao|debito|credito)\b/g, " ")
    .replace(/\d{2}\/\d{2}/g, " ")
    .replace(/parcela\s*\d+\s*\/\s*\d+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function slugifyCategoryHint(description: string): string | null {
  const text = normalizeMerchant(description);
  const rules: Array<[RegExp, string]> = [
    [/salario|holerite|folha|pagamento empresa|pro-labore|prolabore/, "Salário"],
    [/freelance|freela|consultoria|nota fiscal|pix recebido/, "Freelance / Extra"],
    [/rendimento|dividendo|jcp|juros|resgate cdb|cashback/, "Rendimentos"],
    [/supermercado|mercado|carrefour|pao de acucar|assai|atacadao|extra |hortifruti|sams/, "Mercado"],
    [/ifood|rappi|restaurante|padaria|lanchonete|cafe|pizza|burger|sushi|bar /, "Alimentação"],
    [/uber|99app|99pop|posto|shell|ipiranga|combustivel|estacionamento|metro|bilhete|pedagio|sem parar/, "Transporte"],
    [/aluguel|condominio|iptu|energia|enel|cpfl|luz|agua|sabesp|internet|vivo|claro|tim |gas/, "Moradia"],
    [/netflix|spotify|disney|hbo|max|prime video|amazon prime|youtube|icloud|apple one|chatgpt|claude|openai|notion/, "Assinaturas"],
    [/farmacia|drogasil|droga raia|pacheco|hospital|clinica|consulta|medico|plano de saude|academia|smart fit/, "Saúde"],
    [/cinema|ingresso|show|viagem|hotel|airbnb|latam|gol|azul|bar |steam|playstation|xbox/, "Lazer"],
    [/curso|udemy|alura|faculdade|escola|livro|amazon.*livro/, "Educação"],
    [/amazon|mercado livre|magalu|shopee|shein|zara|renner|cea|nike|adidas/, "Compras"],
  ];

  for (const [pattern, name] of rules) {
    if (pattern.test(text)) return name;
  }
  return null;
}

export const ASSET_CLASS_LABELS: Record<string, string> = {
  fixed_income: "Renda Fixa",
  fund: "Fundos",
  stock: "Ações",
  fii: "FIIs",
  etf: "ETFs",
  crypto: "Cripto",
  pension: "Previdência",
  other: "Outros",
};

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  checking: "Conta Corrente",
  savings: "Poupança",
  wallet: "Carteira",
  brokerage: "Corretora",
};
