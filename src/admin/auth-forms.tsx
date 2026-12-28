"use client";

import { useActionState } from "react";
import { changePasswordAction, loginAction } from "./actions";
import { text } from "./text";
import { Button, Notice, TextField } from "./ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="grid gap-4">
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <TextField
        name="username"
        label={text.login.username}
        ltr
        required
        autoComplete="username"
        autoCapitalize="none"
        key={state?.id}
        defaultValue={state?.values?.username as string | undefined}
      />
      <TextField name="password" label={text.login.password} type="password" ltr required autoComplete="current-password" />
      <Button kind="primary" disabled={pending}>
        {text.login.submit}
      </Button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className="grid gap-4">
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      <TextField name="current" label={text.password.current} type="password" ltr required autoComplete="current-password" />
      <TextField
        name="next"
        label={text.password.next}
        hint={text.password.hint}
        type="password"
        ltr
        required
        minLength={12}
        autoComplete="new-password"
      />
      <TextField name="repeat" label={text.password.repeat} type="password" ltr required autoComplete="new-password" />
      <Button kind="primary" disabled={pending}>
        {text.password.submit}
      </Button>
    </form>
  );
}
