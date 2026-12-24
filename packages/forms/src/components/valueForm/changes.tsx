/**
 * What a field shows beyond its control: whether it differs from the form's baseline, and the
 * app's message for it.
 *
 * A change never moves anything. A changed field gets a thin rule in the gutter beside it and
 * a reset button in a slot at the end of its row, and that slot is kept for every field of a
 * form that has a baseline, changed or not, so the controls stay where they are as the
 * person edits. What the baseline had is the reset's tooltip, not a line under the control.
 */

import { Tooltip, byDensity, cn, focusRing, useDensity } from "@vitavision/ui";
import { use, type ReactNode } from "react";

import { toShown } from "../../api/numberSpec";
import { describeValue } from "../../api/valueDiff";
import { getAtPath } from "../../api/valuePath";
import type { FieldMeta } from "./chrome";
import { DenseContext, useForm, type FieldMessage } from "./context";

/** A thin rule in the gutter beside a changed field: a scan cue that takes no room. */
const CHANGED_RULE = "before:absolute before:-left-2.5 before:top-0.5 before:bottom-0.5 before:w-0.5 before:rounded-full before:bg-signal";

/** A message as `{ severity, text }`: a bare string is an error. */
function normalise(message: FieldMessage | string | undefined): FieldMessage | undefined {
  if (message === undefined) return undefined;
  return typeof message === "string" ? { severity: "error", text: message } : message;
}

/** What a field adds to its `Field` or switch. */
export interface FieldExtras {
  /** How many leaves at or under the field differ from the baseline. */
  changes: number;
  /** Whether the field, or anything under it, differs from the baseline. */
  changed: boolean;
  /** The app's error message for the field. */
  error: string | undefined;
  /** The app's warning, to follow the field's description. */
  notes: ReactNode;
}

/**
 * The baseline comparison and the app's message for one field.
 *
 * @param meta - The field.
 * @returns Its extras; all empty for a form with no baseline and no message.
 */
export function useFieldExtras(meta: FieldMeta): FieldExtras {
  const form = useForm();
  const changes = form.baseline?.counts.get(meta.path) ?? 0;
  const message = normalise(form.messages?.[meta.path]);
  const warning = message?.severity === "warning" ? message.text : undefined;
  return {
    changes,
    changed: changes > 0,
    error: message?.severity === "error" ? message.text : undefined,
    notes:
      warning === undefined ? undefined : (
        <span data-message="warning" className="mt-0.5 block text-warn">
          {warning}
        </span>
      ),
  };
}

/** An error message where the control has no error slot of its own (a switch). */
export function ErrorText({ text }: { text: string }) {
  return (
    <span role="alert" data-message="error" className="block text-defect">
      {text}
    </span>
  );
}

/** A description and the extras' notes, as one `Field` description (`undefined` when both are empty). */
export function withNotes(description: ReactNode, notes: ReactNode): ReactNode {
  const has = description !== undefined && description !== null && description !== false && description !== "";
  if (!has) return notes;
  return notes === undefined ? (
    description
  ) : (
    <>
      {description}
      {notes}
    </>
  );
}

/**
 * A leaf's grid cell: its span, the changed rule, and — in a form with a baseline — the reset
 * slot after the control, kept whether or not the field changed.
 */
export function Tracked({
  meta,
  extras,
  span,
  placement,
  onReset,
  children,
}: {
  meta: FieldMeta;
  extras: FieldExtras;
  span: string | undefined;
  /** Where the field's label goes: the slot lines up with the control row. */
  placement: "top" | "side";
  /** Set while the control holds refused input: offers the reset for that too, and drops the input. */
  onReset?: (() => void) | undefined;
  children: ReactNode;
}) {
  const form = useForm();
  const density = useDensity();
  const cell = cn("relative min-w-0", span, extras.changed && CHANGED_RULE);
  const changed = extras.changed ? "" : undefined;
  if (form.baseline === null) {
    return (
      <div className={cell} data-changed={changed}>
        {children}
      </div>
    );
  }
  return (
    <div className={cn(cell, "grid grid-cols-[minmax(0,1fr)_1.25rem] items-start gap-x-1")} data-changed={changed}>
      {children}
      <span
        className={cn(
          "flex items-center justify-center",
          byDensity(density, "h-8", "h-7"),
          // Under a label from above, the slot starts where the control does.
          placement === "top" && byDensity(density, "mt-[1.375rem]", "mt-[1.25rem]"),
        )}
      >
        {(extras.changed || onReset !== undefined) && <ResetButton meta={meta} count={extras.changes} onReset={onReset} />}
      </span>
    </div>
  );
}

/** The changed rule for a block (an object's frame, a switched composite). */
export function changedRule(extras: FieldExtras): string | undefined {
  return extras.changed ? cn("relative", CHANGED_RULE) : undefined;
}

/** What the baseline had at a field, as the reset's tooltip says it. */
function wasText(meta: FieldMeta, was: unknown, count: number): string {
  if (typeof was === "object" && was !== null) return count === 1 ? "1 change" : `${count} changes`;
  if (typeof was === "number") {
    const unit = meta.ui.unit ?? meta.schema["x-unit"];
    const shown = String(toShown(was, meta.ui.scale));
    return unit === undefined ? shown : `${shown} ${unit}`;
  }
  const label = typeof was === "string" ? meta.ui.enumLabels?.[was] : undefined;
  if (label !== undefined) return label;
  if (was === undefined && meta.ui.implied !== undefined) return `${describeValue(meta.ui.implied)} (default)`;
  return describeValue(was);
}

/** The counter-clockwise arrow of a reset, drawn here: `forms` depends on no icon set. */
function ResetIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

/**
 * Puts a field (or a whole block) back to the baseline's value. Its tooltip says what that
 * value is (or, for a block, how many changes it undoes).
 */
export function ResetButton({
  meta,
  count,
  onReset,
  className,
}: {
  meta: FieldMeta;
  count: number;
  onReset?: (() => void) | undefined;
  className?: string | undefined;
}) {
  const form = useForm();
  const dense = use(DenseContext);
  const was = getAtPath(form.baseline?.value, meta.path);
  const text = wasText(meta, was, count);
  const composite = typeof was === "object" && was !== null;
  return (
    <Tooltip content={composite ? `Reset ${text}` : `Reset to ${text}`}>
      <button
        type="button"
        data-reset=""
        data-was={text}
        aria-label={`Reset ${meta.label} to baseline`}
        disabled={form.disabled}
        onClick={() => {
          form.setValue(meta.path, was);
          onReset?.();
        }}
        className={cn(
          "inline-grid shrink-0 cursor-pointer place-items-center rounded-control text-signal transition-colors",
          dense ? "size-4" : "size-5",
          "hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-50",
          focusRing,
          className,
        )}
      >
        <ResetIcon />
      </button>
    </Tooltip>
  );
}
