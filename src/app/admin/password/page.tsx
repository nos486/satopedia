import { redirect } from "next/navigation";
import { logoutAction } from "@/admin/actions";
import { PasswordForm } from "@/admin/auth-forms";
import { text } from "@/admin/text";
import { Notice } from "@/admin/ui";
import { getSession } from "@/server/session";

export default async function PasswordPage() {
  // The only page open to an admin who still has the default password.
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-6 text-2xl font-bold">{text.password.title}</h1>
      {session.mustChangePassword ? <Notice kind="warning">{text.password.mustChange}</Notice> : null}
      <PasswordForm />
      <form action={logoutAction} className="mt-8">
        <button className="text-muted underline underline-offset-4">{text.nav.logout}</button>
      </form>
    </main>
  );
}
