import { describe, expect, it } from "vitest";
import { parseStatementFile } from "@/server/services/import-parser";
import { DEFAULT_SYSTEM_CATEGORIES } from "@/server/storage/defaults";

describe("import-parser (OFX & Brazilian CSV)", () => {
  it("parses OFX bank statements and suggests categories", () => {
    const sampleOfx = `
      <OFX>
        <BANKMSGSRSV1>
          <STMTTRNRS>
            <STMTRS>
              <BANKTRANLIST>
                <STMTTRN>
                  <TRNTYPE>DEBIT
                  <DTPOSTED>20261215120000
                  <TRNAMT>-149.90
                  <FITID>TX-001
                  <MEMO>Supermercado Carrefour
                </STMTTRN>
                <STMTTRN>
                  <TRNTYPE>CREDIT
                  <DTPOSTED>20261205120000
                  <TRNAMT>5000.00
                  <FITID>TX-002
                  <MEMO>Salario Empresa XYZ
                </STMTTRN>
              </BANKTRANLIST>
            </STMTRS>
          </STMTTRNRS>
        </BANKMSGSRSV1>
      </OFX>
    `;

    const result = parseStatementFile("extrato.ofx", sampleOfx, DEFAULT_SYSTEM_CATEGORIES);
    expect(result.format).toBe("ofx");
    expect(result.items).toHaveLength(2);
    expect(result.items[0].externalId).toBe("ofx:TX-001");
    expect(result.items[0].type).toBe("expense");
    expect(result.items[0].amountCents).toBe(14990);
    expect(result.items[0].suggestedCategoryName).toBe("Mercado");
    expect(result.items[1].type).toBe("income");
    expect(result.items[1].suggestedCategoryName).toBe("Salário");
  });

  it("parses semicolon Brazilian CSV statements", () => {
    const sampleCsv = [
      "Data;Descrição;Valor",
      "12/12/2026;iFood Restaurante;-68,50",
      "14/12/2026;Spotify Família;-44,90",
      "05/12/2026;Freelance Projeto;1.250,00",
    ].join("\n");

    const result = parseStatementFile("fatura.csv", sampleCsv, DEFAULT_SYSTEM_CATEGORIES);
    expect(result.format).toBe("csv");
    expect(result.items).toHaveLength(3);
    expect(result.items[0].occurredAt).toBe("2026-12-12");
    expect(result.items[0].amountCents).toBe(6850);
    expect(result.items[0].suggestedCategoryName).toBe("Alimentação");
    expect(result.items[2].type).toBe("income");
    expect(result.items[2].amountCents).toBe(125000);
  });
});
