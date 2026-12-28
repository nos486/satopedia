"use client";

import { useActionState } from "react";
import type { SyncSource } from "@/server/sync/run";
import { reviewAction, syncAction, syncAllAction, syncUploadAction, type FormState } from "./actions";
import { text } from "./text";
import { Button, Notice } from "./ui";

function Answer({ state }: { state: FormState }) {
  if (state?.error) return <Notice kind="error">{state.error}</Notice>;
  return state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null;
}

export function SyncButton({ source, disabled }: { source: SyncSource; disabled: boolean }) {
  const [state, action, pending] = useActionState(syncAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="source" value={source} />
      <Button disabled={pending || disabled} aria-label={`${text.sync.run} ${text.sync.sources[source].name}`}>
        {pending ? text.sync.pending : text.sync.run}
      </Button>
      <Answer state={state} />
    </form>
  );
}

export function SyncAllButton() {
  const [state, action, pending] = useActionState(syncAllAction, null);
  return (
    <form action={action}>
      <Button kind="primary" disabled={pending}>
        {pending ? text.sync.pending : text.sync.runAll}
      </Button>
      <Answer state={state} />
    </form>
  );
}

export function SyncUpload() {
  const [state, action, pending] = useActionState(syncUploadAction, null);
  return (
    <form action={action} className="mt-4 grid max-w-xl gap-4">
      <label className="block">
        <span className="mb-1 block text-sm text-muted">{text.sync.uploadFiles}</span>
        <input
          type="file"
          name="files"
          multiple
          required
          accept=".tsv,.csv,.txt,text/*"
          className="block w-full border border-line p-3"
        />
      </label>
      <div>
        <Button disabled={pending}>{pending ? text.sync.pending : text.sync.uploadRun}</Button>
      </div>
      <Answer state={state} />
    </form>
  );
}

export function ReviewForm({ id, options }: { id: string; options: { value: string; label: string }[] }) {
  const [state, action, pending] = useActionState(reviewAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-3">
        {options.map(({ value, label }) => (
          <Button key={value} name="decision" value={value} disabled={pending}>
            {label}
          </Button>
        ))}
      </div>
      <Answer state={state} />
    </form>
  );
}
