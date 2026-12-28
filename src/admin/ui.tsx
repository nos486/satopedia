import { useId, type ComponentProps, type ReactNode } from "react";
import { fieldName, optionName, text } from "./text";

const control =
  "block w-full border border-line bg-night px-3 py-2 text-ink placeholder:text-muted aria-invalid:border-alert";

export const buttonClass = {
  primary: "inline-block whitespace-nowrap bg-signal px-4 py-2 font-bold text-night hover:brightness-110 disabled:opacity-50",
  secondary: "inline-block whitespace-nowrap border border-line px-4 py-2 text-ink hover:border-muted disabled:opacity-50",
};

export function Button({ kind = "secondary", ...props }: ComponentProps<"button"> & { kind?: keyof typeof buttonClass }) {
  return <button {...props} className={buttonClass[kind]} />;
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">{children}</h1>
      {action}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "ok" | "error" | "warning"; children: ReactNode }) {
  const color = { ok: "border-earth", error: "border-alert", warning: "border-signal" }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`my-4 border-s-4 bg-panel p-4 ${color}`}>
      {children}
    </div>
  );
}

type FieldProps = { name: string; hint?: string; invalid?: boolean; label?: string };

type Control = { id: string; "aria-describedby"?: string; "aria-invalid"?: true; className: string };

function Field({ name, hint, label, invalid, children }: FieldProps & { children: (control: Control) => ReactNode }) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-muted">
        {label ?? fieldName(name)}
      </label>
      {children({
        id,
        "aria-describedby": hint ? hintId : undefined,
        "aria-invalid": invalid || undefined,
        className: control,
      })}
      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** `ltr` is for values that are read left to right, such as numbers, codes and addresses. */
export function TextField({ hint, label, invalid, ltr, ...props }: FieldProps & { ltr?: boolean } & ComponentProps<"input">) {
  return (
    <Field name={props.name} hint={hint} label={label} invalid={invalid}>
      {(control) => <input dir={ltr ? "ltr" : undefined} {...props} {...control} />}
    </Field>
  );
}

export function TextArea({ hint, label, invalid, ...props }: FieldProps & ComponentProps<"textarea">) {
  return (
    <Field name={props.name} hint={hint} label={label} invalid={invalid}>
      {(control) => <textarea rows={3} {...props} {...control} />}
    </Field>
  );
}

export function Select({
  hint,
  label,
  invalid,
  options,
  blank,
  ...props
}: FieldProps & { options: readonly (string | { value: string; label: string })[]; blank?: string } & ComponentProps<"select">) {
  return (
    <Field name={props.name} hint={hint} label={label} invalid={invalid}>
      {(control) => (
        <select {...props} {...control}>
          {blank === undefined ? null : <option value="">{blank}</option>}
          {options.map((option) => {
            const { value, label: optionLabel } =
              typeof option === "string" ? { value: option, label: optionName(option) } : option;
            return (
              <option key={value} value={value}>
                {optionLabel}
              </option>
            );
          })}
        </select>
      )}
    </Field>
  );
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto border border-line">
      <table className="w-full text-start text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:font-normal [&_th]:whitespace-nowrap [&_th]:text-muted">
        <thead className="bg-panel">
          <tr>
            {head.map((cell, index) => (
              <th key={index} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Numbers and codes keep their own direction inside Persian text. */
export function Ltr({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}

export function Empty() {
  return <p className="py-8 text-muted">{text.common.empty}</p>;
}
