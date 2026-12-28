"use client";

import { useActionState } from "react";
import type { Content } from "@/server/changes";
import { saveContentAction } from "./actions";
import { fieldName, text } from "./text";
import { Button, Notice, Select, TextArea, TextField } from "./ui";

/** Texts of a geostationary satellite are edited with the rest of its details, so `withTexts` is false there. */
export function ContentForm({
  slug,
  row,
  withTexts,
  models,
}: {
  slug: string;
  row: Content | null;
  withTexts: boolean;
  models: readonly { id: string; nameFa: string }[];
}) {
  const [state, action, pending] = useActionState(saveContentAction, null);
  const typed = state?.values;
  const field = (name: keyof Content) => ({
    name,
    defaultValue: (typed ? typed[name] : (row?.[name] ?? "").toString()) as string | undefined,
    invalid: state?.invalid?.includes(name),
  });

  return (
    <form action={action} key={state?.id} className="grid gap-6">
      <input type="hidden" name="slug" value={slug} />
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok ? <Notice kind="ok">{state.ok}</Notice> : null}

      {withTexts ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <TextField {...field("nameFa")} />
          <div className="max-lg:hidden" />
          <TextArea {...field("textFa")} rows={8} hint={text.content.textHint} />
          <TextArea {...field("textEn")} dir="ltr" rows={8} hint={text.content.textHint} />
        </div>
      ) : null}

      {models.length > 0 ? (
        <div className="max-w-md">
          <Select
            {...field("model")}
            options={models.map(({ id, nameFa }) => ({ value: id, label: nameFa }))}
            blank={text.content.automaticModel}
          />
        </div>
      ) : (
        <input type="hidden" name="model" value={row?.model ?? ""} />
      )}

      <fieldset className="grid gap-4 border border-line p-4 sm:grid-cols-2">
        <legend className="px-2 font-bold">{text.content.photoTitle}</legend>
        <TextField name="upload" label={text.content.upload} type="file" accept="image/jpeg,image/png,image/webp" hint={text.content.uploadHint} />
        <TextField {...field("photoCredit")} hint={text.content.creditHint} />
        <TextField {...field("photoLicence")} hint={text.content.licenceHint} />
        <TextField {...field("photoPage")} ltr type="url" />
        {row?.photo ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" name="removePhoto" />
            {text.content.removePhoto}
          </label>
        ) : null}
        <label className="flex items-center gap-2">
          <input type="checkbox" name="hidePhoto" defaultChecked={typed ? typed.hidePhoto === "on" : row?.hidePhoto} />
          {fieldName("hidePhoto")}
        </label>
      </fieldset>
      <div>
        <Button kind="primary" disabled={pending}>
          {text.content.save(withTexts)}
        </Button>
      </div>
    </form>
  );
}
