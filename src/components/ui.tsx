import type { ComponentProps, ReactNode } from "react";

/** Numbers, units and Latin names keep their own direction inside Persian text. */
export function Ltr({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={`tabular-nums ${className}`}>
      {children}
    </bdi>
  );
}

export const styles = {
  primary:
    "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-sm bg-signal px-5 py-2 font-bold text-night hover:bg-ink disabled:cursor-default disabled:opacity-50",
  secondary:
    "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-sm border border-muted px-5 py-2 hover:border-ink hover:bg-panel disabled:cursor-default disabled:opacity-50",
  link: "text-signal underline underline-offset-4 hover:text-ink",
  field: "block min-h-12 w-full rounded-sm border border-muted bg-panel px-3 py-2 text-ink placeholder:text-muted",
  label: "mb-1 block text-sm text-muted",
};

export function PageIntro({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-10">
      <h1 className="text-3xl leading-snug font-bold sm:text-4xl sm:leading-snug">{title}</h1>
      {children && <p className="mt-4 max-w-prose text-lg text-muted">{children}</p>}
    </header>
  );
}

export function Notice({ children, tone = "signal" }: { children: ReactNode; tone?: "signal" | "alert" }) {
  return (
    <p className={`max-w-prose border-s-4 bg-panel p-4 ${tone === "alert" ? "border-alert" : "border-signal"}`}>
      {children}
    </p>
  );
}

/** A set of radio buttons that look like one row of buttons. */
export function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  className = "",
  hideLegend = false,
}: {
  legend: string;
  name: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  /** Leaves the legend to screen readers, where the options speak for themselves. */
  hideLegend?: boolean;
}) {
  return (
    <fieldset className={className}>
      <legend className={hideLegend ? "sr-only" : styles.label}>{legend}</legend>
      <div className="flex flex-wrap gap-px overflow-hidden rounded-sm border border-muted bg-muted">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11.5 grow cursor-pointer items-center justify-center bg-panel px-4 py-2 has-checked:bg-signal has-checked:font-bold has-checked:text-night has-focus-visible:-outline-offset-4 has-focus-visible:outline-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Slider({
  label,
  shown,
  ...input
}: { label: string; shown: string } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-4">
        <span className="text-sm text-muted">{label}</span>
        <Ltr className="font-bold">{shown}</Ltr>
      </span>
      {/* Left to right in both languages, like the scales it stands for. */}
      <input type="range" dir="ltr" aria-valuetext={shown} className="mt-1 h-10 w-full cursor-pointer accent-signal" {...input} />
    </label>
  );
}
