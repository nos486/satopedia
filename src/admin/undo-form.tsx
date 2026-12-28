"use client";

import { useActionState } from "react";
import { revertAction } from "./actions";
import { Button, Notice } from "./ui";

export function UndoForm({ batchId, entryId, label }: { batchId: string; entryId?: string; label: string }) {
  const [state, action, pending] = useActionState(revertAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="batchId" value={batchId} />
      {entryId ? <input type="hidden" name="entryId" value={entryId} /> : null}
      <Button disabled={pending}>{label}</Button>
      {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
    </form>
  );
}
