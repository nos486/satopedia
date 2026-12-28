import { fieldName, text } from "./text";

/** Lets an admin hand locked fields back to sync. */
export function UnlockFields({ fields }: { fields: string[] }) {
  if (fields.length === 0) return null;
  return (
    <fieldset className="border border-line p-4">
      <legend className="px-2">{text.satellites.locked}</legend>
      <p className="text-sm text-muted">{text.satellites.lockedHint}</p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {fields.map((name) => (
          <label key={name} className="flex items-center gap-2">
            <input type="checkbox" name="unlock" value={name} />
            {fieldName(name)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
