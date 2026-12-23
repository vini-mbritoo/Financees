import crypto from "node:crypto";
import { z } from "zod";
import { requireSessionUser } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getRepository } from "@/server/storage/repository";

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(40),
  kind: z.enum(["income", "expense", "transfer", "investment"]),
  icon: z.string().trim().max(30).default("tag"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#9BA3B4"),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const repo = getRepository();
    return ok(await repo.listCategories(user.id));
  } catch (err) {
    return handleRouteError(err, "GET /api/v1/categories");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = createCategorySchema.parse(await request.json());
    const repo = getRepository();
    const created = await repo.saveCategory(user.id, {
      id: crypto.randomUUID(),
      userId: user.id,
      name: body.name,
      kind: body.kind,
      icon: body.icon,
      color: body.color,
      createdAt: new Date().toISOString(),
    });
    return ok(created, 201);
  } catch (err) {
    return handleRouteError(err, "POST /api/v1/categories");
  }
}
