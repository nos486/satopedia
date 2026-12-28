"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { styles } from "./ui";

type Props<T> = {
  label: string;
  placeholder: string;
  /** Text for the chosen item, shown until the visitor types. */
  chosen: string;
  /** Finds the items for a query. */
  search: (query: string) => T[];
  itemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  onChoose: (item: T) => void;
  onFocus?: () => void;
  /** Shown in place of the results, for example while they load. */
  message: (query: string, found: number) => string | null;
};

/** A text field with a list of suggestions, following the ARIA combobox pattern. */
export function Combobox<T>(props: Props<T>) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const isOpen = query !== null;
  const items = isOpen ? props.search(query) : [];
  const message = isOpen ? props.message(query, items.length) : null;
  const activeItem = items[active];

  const close = () => setQuery(null);
  const choose = (item: T) => {
    props.onChoose(item);
    close();
  };

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) setQuery("");
      else if (items.length > 0) {
        setActive((active + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
      }
    } else if (event.key === "Enter" && activeItem) {
      event.preventDefault();
      choose(activeItem);
    } else if (event.key === "Escape") close();
  }

  return (
    <div className="relative">
      <label htmlFor={id} className={styles.label}>
        {props.label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={activeItem ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        className={styles.field}
        placeholder={props.placeholder}
        value={query ?? props.chosen}
        onFocus={(event) => {
          props.onFocus?.();
          event.target.select();
        }}
        onClick={() => {
          setActive(0);
          if (!isOpen) setQuery("");
        }}
        onChange={(event) => {
          setActive(0);
          setQuery(event.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
      />
      {(items.length > 0 || message) && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-sm border border-muted bg-panel shadow-lg shadow-night">
          <ul id={`${id}-list`} role="listbox" aria-label={props.label}>
            {items.map((item, index) => (
              <li
                key={props.itemKey(item)}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                className="cursor-pointer px-3 py-2 aria-selected:bg-line"
                onPointerMove={() => setActive(index)}
                // The field must keep the focus until the choice is made.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}
              >
                {props.renderItem(item)}
              </li>
            ))}
          </ul>
          {message && (
            <p role="status" className="px-3 py-3 text-muted">
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
