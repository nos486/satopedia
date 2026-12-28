"use client";

import { useActionState } from "react";
import { clearAction } from "./actions";
import { text } from "./text";
import { Button, Notice, TextField } from "./ui";

export function ClearForm({ satellites }: { satellites: number }) {
  const [state, action, pending] = useActionState(clearAction, null);
  return (
    <form action={action} key={state?.id} className="grid max-w-xl gap-6">
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}
      <p>{text.clear.everything(satellites)}</p>
      <TextField
        name="confirm"
        label={text.clear.confirm}
        required
        autoComplete="off"
        invalid={state?.invalid?.includes("confirm")}
      />
      <div>
        <Button kind="primary" disabled={pending}>
          {text.clear.submit}
        </Button>
      </div>
    </form>
  );
}
