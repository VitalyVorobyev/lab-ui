/*
 * Text entry.
 *
 * `controlClasses` is exported so a native control that isn't one of the wrapped ones below
 * can still pick up the shared palette and focus treatment.
 */

import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";

import { byDensity, useDensity } from "./Density";
import { useFieldDescription } from "./Field";
import { cn, focusRingInset } from "./cn";
import { formatNumber, parseNumber } from "./numberText";

/**
 * The shared look of a text-like control — border, palette, placeholder, hover, disabled and
 * focus — for a native control that is not one of `Input`, `NumberInput` or `Textarea`.
 * Add the height with `useControlHeight()`.
 */
export const controlClasses = cn(
  "w-full rounded-control border border-line-strong bg-raised px-2.5 text-sm text-fg",
  "placeholder:text-fg-subtle",
  "transition-colors hover:border-fg-subtle",
  "disabled:cursor-not-allowed disabled:opacity-50",
  focusRingInset,
);

/**
 * The former name of `controlClasses`, kept as an alias for existing consumers.
 *
 * @deprecated Use `Input`, `NumberInput`, `Textarea` or `Select`, or `controlClasses`.
 */
export const inputClasses = controlClasses;

/**
 * The control height in force — exported so an app's own native control can match.
 *
 * @returns A Tailwind height class: `h-8` comfortable, `h-7` compact.
 */
export function useControlHeight(): string {
  return byDensity(useDensity(), "h-8", "h-7");
}

/**
 * A single-line text input. Takes every `<input>` prop, `ref` included; inside a `Field` it
 * is described by the field's description and error.
 */
export function Input({ className, "aria-describedby": describedBy, ...rest }: ComponentProps<"input">) {
  return <input {...useFieldDescription(describedBy)} {...rest} className={cn(controlClasses, useControlHeight(), className)} />;
}

/**
 * Props of `NumberInput`: every `<input>` prop, `ref` included, with numeric bounds, a `unit`,
 * and an optional number-valued API (`onValueChange`, `precision`).
 */
export type NumberInputProps = Omit<ComponentProps<"input">, "min" | "max" | "value"> & {
  /**
   * The value. As text, it is the native input's `value`. With `onValueChange` it is a
   * number, and `null` shows an empty field.
   */
  value?: string | number | readonly string[] | null | undefined;
  /**
   * Makes the field number-valued.
   *
   * - **While focused** it keeps the text as typed. A keystroke is reported only when the
   *   text is a finite number inside `[min, max]` and differs from `value`. Empty, partial
   *   (`-`, `1e`) and out-of-range text is never reported, so clearing a field to retype it
   *   does not pass through 0, and typing `5` on the way to `50` does not report a value under
   *   `min`.
   * - **Enter** shows the value at `precision`. **Escape** restores the value the field had
   *   on focus.
   * - **On leaving**, the field shows `value` again, unless `onRefusedChange` keeps refused text.
   */
  onValueChange?: ((value: number) => void) | undefined;
  /**
   * A rule on top of `min` and `max` for a number-valued field, such as "whole numbers only":
   * a number it returns `false` for is refused like one out of range.
   */
  validate?: ((value: number) => boolean) | undefined;
  /**
   * Makes a number-valued field keep text it refused when it is left, so the app can say why
   * beside it. Called with the refused number (`NaN` for text that is not a number, such as
   * `1e`), and with `null` once nothing is refused.
   *
   * The text stays, marked `aria-invalid`, until it is corrected or emptied, Escape restores
   * the value, or `value` changes from outside. A number is refused as it is typed; text that
   * is not a number only on leaving or on Enter, because `-` may be the start of `-5`, and it
   * does not count as an emptied field (`onClear`). Unmounting the field is not reported.
   */
  onRefusedChange?: ((refused: number | null) => void) | undefined;
  /**
   * Called when a number-valued field is committed empty (left, or Enter pressed, with no
   * text), for a quantity that may be unset. Without it, emptying the field and leaving it
   * restores `value`.
   */
  onClear?: (() => void) | undefined;
  /**
   * Decimals shown when a number-valued field is not being edited. Without it the number is
   * shown as JavaScript prints it.
   */
  precision?: number | undefined;
  /** The smallest accepted value. */
  min?: number | undefined;
  /** The largest accepted value. */
  max?: number | undefined;
  /**
   * The quantity's unit (`mm`, `m`, `°`, `px`), written inside the field after the number, in
   * mono and muted. It is not part of the value. It is announced as the field's description
   * (`aria-describedby`): after the caller's own `aria-describedby`, before a surrounding
   * `Field`'s description and error.
   */
  unit?: string | undefined;
};

/**
 * A number, with the schema's own bounds attached and, optionally, its unit written in the
 * field.
 *
 * `font-mono` because these are read as quantities and compared down a column. Takes every
 * `<input>` prop, `ref` included (`type` is always `number`); `className`, `style` and `ref`
 * always go to the `<input>`.
 *
 * With a `unit`, the input sits in a `relative` full-width wrapper carrying `data-unit`, keeps
 * room on its right for the unit, and is described by it; size such a field through its
 * container. Without one — or with `""` — the markup is exactly the plain input.
 *
 * With `onValueChange` the field is number-valued: `value` is a number (`null` shows empty), the
 * typed text survives while the field has focus, and only finite numbers inside `[min, max]`
 * are reported (see `onValueChange`; `onClear` reports an emptied field, `onRefusedChange` keeps
 * and reports refused text). Without it the field is the native text-valued input.
 */
export function NumberInput({ onValueChange, onClear, precision, validate, onRefusedChange, ...props }: NumberInputProps) {
  if (onValueChange) {
    return (
      <ValueNumberInput
        {...props}
        onValueChange={onValueChange}
        onClear={onClear}
        precision={precision}
        validate={validate}
        onRefusedChange={onRefusedChange}
      />
    );
  }
  const { unit, ...rest } = props;
  // A `null` text value is an empty field, not a switch to uncontrolled.
  const text = (rest.value === null ? { ...rest, value: "" } : rest) as TextNumberInputProps;
  return unit === undefined || unit === "" ? <PlainNumberInput {...text} /> : <UnitNumberInput unit={unit} {...text} />;
}

type NumberValuedProp = "onValueChange" | "onClear" | "precision" | "validate" | "onRefusedChange";

type TextNumberInputProps = Omit<NumberInputProps, "unit" | "value" | NumberValuedProp> & {
  value?: string | number | readonly string[] | undefined;
};

/** A number-valued field being edited, or left with refused text in it. */
interface Draft {
  /** The text as typed (`""` for text the browser does not read as a number). */
  text: string;
  /** The value on focus, which Escape restores. */
  initial: number | null;
  /** The last number reported while editing: `value` arriving at it is no outside change. */
  reported: number | undefined;
  /** The refused number (`NaN` for text that is not one) and the value it did not replace. */
  refused: { number: number; value: number | null } | null;
  /** Whether the field has been left. */
  left: boolean;
}

/** The number-valued field: formatted at rest, the typed text while focused. */
function ValueNumberInput({
  value,
  onValueChange,
  onClear,
  precision,
  validate,
  onRefusedChange,
  step,
  min,
  max,
  onFocus,
  onBlur,
  onChange,
  onInput,
  onKeyDown,
  ...rest
}: Omit<NumberInputProps, "onValueChange"> & { onValueChange: (value: number) => void }) {
  const numeric = typeof value === "number" ? value : null;
  const show = (v: number | null) => (v === null ? "" : precision === undefined ? String(v) : formatNumber(v, precision));
  // Non-null while the field is being edited, and after that while it holds refused text.
  const [draft, setDraft] = useState<Draft | null>(null);
  const keeps = onRefusedChange !== undefined;

  const accepts = (number: number) =>
    !Number.isNaN(number) && (min === undefined || number >= min) && (max === undefined || number <= max) && validate?.(number) !== false;

  // Refused text goes when the rules now accept it, or when `value` changes from outside.
  const [epoch, setEpoch] = useState(0);
  const held = draft?.refused ?? null;
  const stale = held !== null && (accepts(held.number) || (numeric !== held.value && numeric !== draft?.reported));
  if (stale && draft) {
    setDraft(draft.left ? null : { ...draft, text: show(numeric), refused: null });
    // Text that is not a number is invisible to React, so it cannot replace it by an empty value.
    if (Number.isNaN(held.number)) setEpoch(epoch + 1);
  }
  const refused = held === null || stale ? null : held.number;

  const told = useRef<number | null>(null);
  useEffect(() => {
    if (Object.is(told.current, refused)) return;
    told.current = refused;
    onRefusedChange?.(refused);
  }, [refused, onRefusedChange]);

  /** An emptied field, committed: cleared if the caller allows it and it was not already empty. */
  const commitEmpty = (text: string) => {
    if (text.trim() === "" && numeric !== null) onClear?.();
  };

  /** The draft as it is committed: text that is not a number is refused now. */
  const settle = (current: Draft, input: HTMLInputElement): Draft =>
    keeps && input.validity.badInput ? { ...current, refused: { number: NaN, value: numeric } } : { ...current };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (draft && event.key === "Enter") {
      const next = settle(draft, event.currentTarget);
      if (next.refused === null) {
        commitEmpty(draft.text);
        next.text = draft.text.trim() === "" && onClear ? "" : show(numeric);
      }
      setDraft(next);
    } else if (draft && event.key === "Escape") {
      event.preventDefault();
      if (draft.initial !== numeric) {
        if (draft.initial === null) onClear?.();
        else onValueChange(draft.initial);
      }
      if (keeps && event.currentTarget.validity.badInput) event.currentTarget.value = "";
      setDraft({ ...draft, text: show(draft.initial), refused: null });
    }
    onKeyDown?.(event);
  };

  return (
    <NumberInput
      key={epoch}
      {...rest}
      {...(refused !== null && { "aria-invalid": true })}
      value={draft?.text ?? show(numeric)}
      step={step ?? "any"}
      min={min}
      max={max}
      onFocus={(event) => {
        setDraft(
          draft && refused !== null
            ? { ...draft, initial: numeric, left: false }
            : { text: show(numeric), initial: numeric, reported: undefined, refused: null, left: false },
        );
        onFocus?.(event);
      }}
      onBlur={(event) => {
        const next = draft && settle(draft, event.currentTarget);
        if (next && next.refused === null) commitEmpty(next.text);
        setDraft(next && next.refused !== null ? { ...next, left: true } : null);
        onBlur?.(event);
      }}
      onKeyDown={keyDown}
      onChange={(event) => {
        const text = event.currentTarget.value;
        const parsed = parseNumber(text);
        const taken = parsed !== null && accepts(parsed);
        const reports = taken && parsed !== numeric;
        setDraft((current) => ({
          text,
          initial: current === null ? numeric : current.initial,
          reported: reports ? parsed : current?.reported,
          refused: keeps && !taken && text.trim() !== "" ? { number: parsed ?? NaN, value: numeric } : null,
          left: false,
        }));
        if (reports) onValueChange(parsed);
        onChange?.(event);
      }}
      onInput={(event) => {
        // `onChange` does not see an edit of text that is not a number: its value stays "".
        if (refused !== null && Number.isNaN(refused)) setDraft((current) => current && { ...current, refused: null });
        onInput?.(event);
      }}
    />
  );
}

function PlainNumberInput({ className, "aria-describedby": describedBy, ...rest }: TextNumberInputProps) {
  return (
    <input
      {...useFieldDescription(describedBy)}
      {...rest}
      type="number"
      inputMode="decimal"
      className={cn(controlClasses, useControlHeight(), "font-mono tabular-nums", className)}
    />
  );
}

/*
 * A component of its own so that only a field with a unit calls `useId`: a plain
 * `NumberInput` stays byte-identical to the one before `unit` existed, down to the ids React
 * hands the elements rendered after it.
 */
function UnitNumberInput({ unit, style, "aria-describedby": describedBy, ...rest }: TextNumberInputProps & { unit: string }) {
  const unitId = useId();
  return (
    <span data-unit={unit} className="relative flex w-full min-w-0 items-center">
      <PlainNumberInput
        {...rest}
        aria-describedby={describedBy ? `${describedBy} ${unitId}` : unitId}
        // Room for the unit: its width in the unit's own characters, plus the field's padding.
        style={{ paddingInlineEnd: `calc(${unit.length}ch + 1rem)`, ...style }}
      />
      {/* `aria-hidden` keeps the unit out of the field's *name* when a `<label>` wraps it;
          `aria-describedby` still reads it, as the description. */}
      <span
        id={unitId}
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-xs text-fg-subtle select-none"
      >
        {unit}
      </span>
    </span>
  );
}
