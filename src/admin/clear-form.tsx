"use client";

import { useActionState } from "react";
import { clearAction } from "./actions";
import { text } from "./text";
import { Button, Notice, TextField } from "./ui";

export function ClearForm({ satellites, transponders }: { satellites: number; transponders: number }) {
  const [state, action, pending] = useActionState(clearAction, null);
  const scopes = [
    { value: "transponders", label: text.clear.transponders(transponders) },
    { value: "everything", label: text.clear.everything(satellites) },
  ];
  return (
    <form action={action} key={state?.id} className="grid max-w-xl gap-6">
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm text-muted">{text.clear.scope}</legend>
        {scopes.map(({ value, label }) => (
          <label key={value} className="flex items-center gap-2">
            <input type="radio" name="scope" value={value} required defaultChecked={state?.values?.scope === value} />
            {label}
          </label>
        ))}
      </fieldset>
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
