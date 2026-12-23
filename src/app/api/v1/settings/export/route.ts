import { NextResponse } from "next/server";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
    const snapshot = await getRepository().getUserSnapshot(user.id);

    if (format === "csv") {
      const escape = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = ["data", "competencia", "tipo", "descricao", "valor_reais", "origem"].join(";");
      const lines = snapshot.transactions.map((t) =>
        [
          escape(t.occurredAt),
          escape(t.competenceDate),
          escape(t.type),
          escape(t.description),
          escape((t.amountCents / 100).toFixed(2).replace(".", ",")),
          escape(t.source),
        ].join(";"),
      );
      return new NextResponse([header, ...lines].join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="financees-transacoes.csv"',
          "Cache-Control": "private, no-store",
        },
      });
    }

    return new NextResponse(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          app: "Financees",
          ...snapshot,
        },
        null,
        2,
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": 'attachment; filename="financees-exportacao-lgpd.json"',
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/settings/export");
  }
}
