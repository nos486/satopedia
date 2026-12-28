import { redirect } from "next/navigation";
import { LoginForm } from "@/admin/auth-forms";
import { text } from "@/admin/text";
import { getSession } from "@/server/session";

export default async function LoginPage() {
  if (await getSession()) redirect("/admin");
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-6 text-2xl font-bold">{text.login.title}</h1>
      <LoginForm />
    </main>
  );
}
