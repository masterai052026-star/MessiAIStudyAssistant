import { redirect } from "next/navigation";
import { currentUser, hasAnyAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await hasAnyAdmin())) redirect("/setup");
  const u = await currentUser();
  if (!u) redirect("/login");
  redirect(u.role === "admin" ? "/admin" : "/student");
}
