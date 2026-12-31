import { useLayoutEffect, useRef, useState } from "react";
import { TextField } from "./Field";
import type { Wrap } from "./Frame";
import { DateButton } from "./Picks";
import { t } from "./i18n";
import { slashed, toIso } from "./typedDate";

/** A date of birth, typed on the number pad, or picked on the wheels from its button. `onChange` gets "1990-07-14", or nothing until it's a real, whole date. */
export default function BirthField({ value, onChange, max, label, error: said, ...wrap }: Wrap & { label: string; value: string; onChange: (iso: string) => void; max: string }) {
  const [shown, setShown] = useState(() => value.split("-").reverse().join("/"));
  const input = useRef<HTMLSpanElement>(null);
  const caret = useRef<number | null>(null);
  // Correcting a number in the middle: the cursor stays there instead of jumping to the end.
  useLayoutEffect(() => {
    if (caret.current !== null) input.current?.querySelector("input")?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [shown]);
  const iso = toIso(shown);
  const error = shown.length < 10 ? said : !iso ? t("That date doesn't exist.") : iso > max ? t("You must be at least 15 years old.") : undefined;
  return (
    <span ref={input} style={{ display: "contents" }}>
      <TextField {...wrap} label={label} error={error} value={shown} inputMode="numeric" autoComplete="bday" placeholder={t("DD/MM/YYYY")} required
        action={<DateButton title={label} value={iso} min="1920-01-01" max={max} start="1995-06-15" onChange={(v) => { setShown(v.split("-").reverse().join("/")); onChange(v); }} />}
        onChange={(e) => {
          const { value: typed, selectionStart: at } = e.target;
          const next = slashed(typed, shown);
          if (at !== null && at < typed.length) caret.current = Math.min(at, next.length);
          setShown(next);
          onChange(toIso(next));
        }} />
    </span>
  );
}
