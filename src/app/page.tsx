import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";

export default async function RootPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");
  redirect("/login");
}
