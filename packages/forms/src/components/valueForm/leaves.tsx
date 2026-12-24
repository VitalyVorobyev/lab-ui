/**
 * The controls of a `SchemaValueForm`: one per kind of leaf value. Each reads its own value
 * from the form by path and writes its own leaf back; none knows its neighbours.
 */

import {
  Button,
  Checkbox,
  Field,
  Input,
  NumberInput,
  SegmentedControl,
  Select,
  Switch,
  Textarea,
  byDensity,
  cn,
  useDensity,
} from "@vitavision/ui";
import { use, useState, type ReactNode } from "react";

import { firstParagraph } from "../../api/firstParagraph";
import { checkNumber, numberSpec, rangeText, toShown, toStored } from "../../api/numberSpec";
import { displayValue } from "../../api/schemaForm";
import type { EnumOption } from "../../api/schemaValue";
import { defaultValueForSchema } from "../../api/schemaValue";
import { getAtPath } from "../../api/valuePath";
import type { FieldWidget } from "../../api/uiSchema";
import { useChrome, usePlacement, spanClass, type FieldMeta } from "./chrome";
import { ErrorText, Tracked, useFieldExtras, withNotes } from "./changes";
import { DenseContext, useForm, useRefused } from "./context";

/**
 * `required` as the marker shows it: only while the field is empty. A mark on a field that
 * holds a value asks for nothing, and a sheet of them is noise. A nullable field is never
 * mandatory.
 */
function marked(meta: FieldMeta, filled: boolean): boolean {
  return meta.required && !meta.nullable && !filled;
}

/** Where `null` is a legal value, an empty control says so. */
const NULL_PLACEHOLDER = "none";

/**
 * What an empty control shows: the app's implied value (what the consumer uses in its
 * place), else the schema default while the key is absent (that is the value the consumer
 * will use), else `none` for an explicit `null` or a nullable field with no non-null default.
 */
function placeholderFor(meta: FieldMeta, value: unknown, fallback: string | undefined): string | undefined {
  if (meta.ui.implied !== undefined && meta.ui.implied !== null) {
    const implied = meta.ui.implied;
    return typeof implied === "number" ? String(toShown(implied, meta.ui.scale)) : displayValue(implied);
  }
  if (value === null) return meta.nullable ? NULL_PLACEHOLDER : fallback;
  return fallback ?? (meta.nullable ? NULL_PLACEHOLDER : undefined);
}

/**
 * The field with the chosen option's sentence added to its hint, where descriptions are
 * hints and the app gave no hint of its own: a line under a control would move what follows
 * it each time the choice changes.
 */
export function explainedMeta(meta: FieldMeta, formMode: "hint" | "inline" | "none", sentence: string): FieldMeta {
  if (sentence === "" || meta.ui.hint !== undefined || (meta.ui.descriptionAs ?? formMode) !== "hint") return meta;
  const own = firstParagraph(meta.schema.description);
  return { ...meta, ui: { ...meta.ui, hint: own === "" ? sentence : `${own} ${sentence}` } };
}

/** A number field: bounds, unit and a verdict on what was typed. */
export function NumberLeaf({ meta }: { meta: FieldMeta }) {
  const form = useForm();
  const value = getAtPath(form.value, meta.path);
  const spec = numberSpec(meta.schema, meta.ui);
  const chrome = useChrome(meta, rangeText(spec));
  const placement = usePlacement();
  const extras = useFieldExtras(meta);
  // The number the control holds but the form did not take (`NaN` for text that is not one).
  const [refused, setRefused] = useState<number | null>(null);
  const [resets, setResets] = useState(0);
  const error = refused === null ? undefined : checkNumber(spec, refused);
  useRefused(meta.path, refused !== null);

  const fallback = meta.schema.default;
  const scale = meta.ui.scale;
  // With an implied value, an empty field already means it: clearing never writes it.
  const restore = meta.ui.implied === undefined && (meta.ui.restoreDefaultOnClear ?? true);
  let onClear: (() => void) | undefined;
  if (meta.nullable && meta.ui.clearTo === "null") onClear = () => form.setValue(meta.path, null);
  else if (!meta.required) {
    onClear = () => form.setValue(meta.path, restore && typeof fallback === "number" ? fallback : undefined);
  } else if (meta.nullable) onClear = () => form.setValue(meta.path, null);
  else if (restore && typeof fallback === "number") onClear = () => form.setValue(meta.path, fallback);
  else if (restore) onClear = () => form.setValue(meta.path, defaultValueForSchema(meta.schema, form.schema));

  // The refused text is the control's own, so a reset that leaves the value as it is needs a new control.
  const discard = () => {
    setRefused(null);
    setResets(resets + 1);
  };

  return (
    <Tracked
      meta={meta}
      extras={extras}
      span={spanClass(form.columns, meta.ui, 1)}
      placement={placement}
      onReset={refused === null ? undefined : discard}
    >
      <Field
        layout={placement}
        label={meta.label}
        required={marked(meta, typeof value === "number")}
        annotation={chrome.annotation}
        description={withNotes(chrome.description, extras.notes)}
        error={error ?? extras.error}
      >
        <NumberInput
          key={resets}
          aria-label={meta.label}
          disabled={form.disabled}
          placeholder={placeholderFor(meta, value, typeof fallback === "number" ? String(toShown(fallback, scale)) : undefined)}
          value={typeof value === "number" ? toShown(value, scale) : null}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          unit={spec.unit}
          // The control knows `[min, max]`; the integer rule and the exclusive bounds are ours.
          validate={(next) => checkNumber(spec, next) === undefined}
          onRefusedChange={setRefused}
          onValueChange={(next) => form.setValue(meta.path, toStored(next, scale))}
          onClear={onClear}
        />
      </Field>
    </Tracked>
  );
}

/**
 * A string field. Emptying a nullable one removes an optional key (the schema default
 * applies) and writes `null` for a required key or under `clearTo: "null"`; a field that
 * cannot be `null` keeps `""`.
 */
export function TextLeaf({ meta }: { meta: FieldMeta }) {
  const form = useForm();
  const value = getAtPath(form.value, meta.path);
  const chrome = useChrome(meta);
  const placement = usePlacement();
  const extras = useFieldExtras(meta);
  const fallback = meta.schema.default;

  return (
    <Tracked meta={meta} extras={extras} span={spanClass(form.columns, meta.ui, 1)} placement={placement}>
      <Field
        layout={placement}
        label={meta.label}
        required={marked(meta, typeof value === "string" && value !== "")}
        annotation={chrome.annotation}
        description={withNotes(chrome.description, extras.notes)}
        error={extras.error}
      >
        <Input
          className="font-mono"
          autoComplete="off"
          spellCheck={false}
          aria-label={meta.label}
          disabled={form.disabled}
          placeholder={placeholderFor(meta, value, typeof fallback === "string" ? fallback : undefined)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => {
            const text = event.currentTarget.value;
            if (text !== "" || !meta.nullable) form.setValue(meta.path, text);
            else if (meta.ui.clearTo === "null" || meta.required) form.setValue(meta.path, null);
            else form.setValue(meta.path, undefined);
          }}
        />
      </Field>
    </Tracked>
  );
}

/** A choice among a few values (all shown) or many (a picker). */
export function Chooser({
  label,
  options,
  value,
  onChoose,
  unsetLabel,
  widget,
  disabled,
}: {
  label: string;
  options: { value: string; label: string }[];
  /** The chosen option's value, or `""`. */
  value: string;
  onChoose: (value: string) => void;
  /** Adds an entry that returns the field to unset (a nullable value). */
  unsetLabel?: string | undefined;
  widget?: FieldWidget | undefined;
  disabled: boolean;
}) {
  const size = byDensity(useDensity(), "md", "sm");
  const strip = widget === "segmented" || (widget !== "select" && options.length <= 3 && unsetLabel === undefined);
  return strip ? (
    <SegmentedControl aria-label={label} size={size} disabled={disabled} value={value} options={options} onValueChange={onChoose} />
  ) : (
    <Select
      aria-label={label}
      disabled={disabled}
      value={value}
      options={options}
      placeholder={unsetLabel ?? "Choose…"}
      unsetLabel={unsetLabel}
      onValueChange={onChoose}
    />
  );
}

/** A closed set of primitives: `enum`, `const`, or `oneOf` of `{ const }`. */
export function EnumLeaf({ meta, options }: { meta: FieldMeta; options: EnumOption[] }) {
  const form = useForm();
  const dense = use(DenseContext);
  const value = getAtPath(form.value, meta.path);
  const placement = usePlacement();
  const extras = useFieldExtras(meta);

  const shown = options.map((option) => ({
    value: String(option.value),
    label: meta.ui.enumLabels?.[String(option.value)] ?? option.label,
  }));
  // An absent key is the app's implied value or the schema default, so that is the option
  // shown as chosen; with an implied value, `null` means it too.
  const implied = meta.ui.implied;
  const effective = value === undefined ? (implied ?? meta.schema.default) : value === null && implied !== undefined ? implied : value;
  const selected = options.find((option) => option.value === effective);
  // The chosen option's own sentence ("No distortion; no parameter block.") goes where the
  // field's description goes: into the hint, or under the strip when descriptions are inline.
  const sentence = dense ? "" : firstParagraph(selected?.description);
  const chrome = useChrome(explainedMeta(meta, form.descriptionAs, sentence));
  const inline = (meta.ui.descriptionAs ?? form.descriptionAs) === "inline" ? sentence : "";
  const description: ReactNode =
    inline !== "" && chrome.description !== undefined ? (
      <>
        {chrome.description} {inline}
      </>
    ) : inline !== "" ? (
      inline
    ) : (
      chrome.description
    );

  return (
    <Tracked meta={meta} extras={extras} span={spanClass(form.columns, meta.ui, 1)} placement={placement}>
      <Field
        layout={placement}
        as="group"
        label={meta.label}
        required={marked(meta, selected !== undefined)}
        annotation={chrome.annotation}
        description={withNotes(description, extras.notes)}
        error={extras.error}
      >
        <Chooser
          label={meta.label}
          options={shown}
          value={selected === undefined ? "" : String(selected.value)}
          widget={meta.ui.widget}
          disabled={form.disabled}
          unsetLabel={meta.nullable && implied === undefined ? "None" : undefined}
          onChoose={(chosen) => {
            if (chosen === "") {
              if (meta.nullable) form.setValue(meta.path, null);
              return;
            }
            const option = options.find((candidate) => String(candidate.value) === chosen);
            if (option === undefined) return;
            // The implied value needs no key: an optional field drops it, a nullable one is `null`.
            if (implied !== undefined && option.value === implied && (!meta.required || meta.nullable)) {
              form.setValue(meta.path, meta.required ? null : undefined);
            } else form.setValue(meta.path, option.value);
          }}
        />
      </Field>
    </Tracked>
  );
}

/**
 * A boolean: a switch (the default) or a checkbox. In a side placement it is a property
 * row: the label in the label column, the control right of it, the notes under the control.
 */
export function BooleanLeaf({ meta }: { meta: FieldMeta }) {
  const form = useForm();
  const density = useDensity();
  const value = getAtPath(form.value, meta.path);
  const chrome = useChrome(meta);
  const extras = useFieldExtras(meta);
  const side = usePlacement() === "side";
  const notes = withNotes(withNotes(chrome.description, extras.error ? <ErrorText text={extras.error} /> : undefined), extras.notes);
  const props = {
    checked: value === true,
    onCheckedChange: (next: boolean) => form.setValue(meta.path, next),
    disabled: form.disabled,
  };

  if (side) {
    // The visible label sits in the label column; the control keeps the name for assistive technology.
    const named = <span className="sr-only">{meta.label}</span>;
    return (
      <Tracked meta={meta} extras={extras} span={spanClass(form.columns, meta.ui, 1)} placement="side">
        <div
          data-layout="side"
          className={cn(
            "grid min-w-0 grid-cols-[var(--field-label-w,8.5rem)_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5",
            byDensity(density, "min-h-8", "min-h-7"),
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate text-xs font-medium text-fg" title={meta.label}>
              {meta.label}
            </span>
            {chrome.hint}
          </span>
          {meta.ui.widget === "checkbox" ? (
            <Checkbox {...props} aria-label={meta.label} className="justify-self-start" />
          ) : (
            <Switch {...props} label={named} className="justify-self-start" />
          )}
          {present(notes) && <div className="col-start-2 text-xs leading-snug text-fg-muted">{notes}</div>}
        </div>
      </Tracked>
    );
  }

  const rich = { ...props, label: meta.label, description: notes };
  return (
    <Tracked meta={meta} extras={extras} span={spanClass(form.columns, meta.ui, 1)} placement="side">
      <div className={cn("flex min-w-0 items-start gap-1.5", byDensity(density, "min-h-8", "min-h-7"))}>
        {meta.ui.widget === "checkbox" ? <Checkbox {...rich} /> : <Switch {...rich} />}
        {chrome.hint !== null && <span className="mt-0.5">{chrome.hint}</span>}
      </div>
    </Tracked>
  );
}

function present(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

function pretty(value: unknown): string {
  return value === undefined ? "" : JSON.stringify(value, null, 2);
}

/**
 * Anything the form has no control for, as JSON.
 *
 * What is typed is kept as typed. A valid edit goes to the form; an invalid one shows its
 * parse error and leaves the last good value where it was. The text only resets when the
 * value changes from outside.
 */
export function JsonLeaf({ meta }: { meta: FieldMeta }) {
  const form = useForm();
  const value = getAtPath(form.value, meta.path);
  const chrome = useChrome(meta);
  const extras = useFieldExtras(meta);
  const canonical = JSON.stringify(value) ?? "";
  const [draft, setDraft] = useState<{ text: string; error: string | undefined; base: string }>(() => ({
    text: pretty(value),
    error: undefined,
    base: canonical,
  }));
  if (draft.base !== canonical) setDraft({ text: pretty(value), error: undefined, base: canonical });
  useRefused(meta.path, draft.error !== undefined);

  const edit = (text: string) => {
    if (text.trim() === "") {
      if (meta.required) {
        setDraft({ text, error: "Enter a JSON value", base: draft.base });
      } else {
        setDraft({ text, error: undefined, base: "" });
        form.setValue(meta.path, undefined);
      }
      return;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      setDraft({ text, error: undefined, base: JSON.stringify(parsed) });
      form.setValue(meta.path, parsed);
    } catch (problem) {
      setDraft({ text, error: `Invalid JSON: ${problem instanceof Error ? problem.message : String(problem)}`, base: draft.base });
    }
  };

  return (
    <Tracked meta={meta} extras={extras} span={spanClass(form.columns, meta.ui, 2)} placement="top">
      <Field
        label={meta.label}
        required={marked(meta, value !== undefined)}
        annotation={chrome.annotation}
        description={withNotes(chrome.description, extras.notes)}
        error={draft.error ?? extras.error}
      >
        <Textarea
          mono
          rows={Math.min(Math.max(draft.text.split("\n").length, 3), 12)}
          spellCheck={false}
          aria-label={meta.label}
          disabled={form.disabled}
          value={draft.text}
          onChange={(event) => edit(event.currentTarget.value)}
        />
      </Field>
    </Tracked>
  );
}

interface RowIds {
  ids: number[];
  next: number;
}

/** Grow or shrink the row ids to `length`, keeping the ids of the rows that stay. */
function syncIds(rows: RowIds, length: number): RowIds {
  if (rows.ids.length === length) return rows;
  const ids = rows.ids.slice(0, length);
  let next = rows.next;
  while (ids.length < length) ids.push(next++);
  return { ids, next };
}

/**
 * An array of strings as a list: one input per entry, add and remove.
 *
 * Each row has an id of its own, so removing the second of three keeps the focus and the
 * cursor of the others instead of re-keying them by position.
 */
export function StringListLeaf({
  meta,
  minItems,
  maxItems,
}: {
  meta: FieldMeta;
  minItems?: number | undefined;
  maxItems?: number | undefined;
}) {
  const form = useForm();
  const value = getAtPath(form.value, meta.path);
  const chrome = useChrome(meta);
  const extras = useFieldExtras(meta);
  const raw: unknown[] = Array.isArray(value) ? (value as unknown[]) : [];
  const [rows, setRows] = useState<RowIds>(() => syncIds({ ids: [], next: 0 }, raw.length));
  const synced = syncIds(rows, raw.length);
  if (synced !== rows) setRows(synced);

  const write = (list: unknown[]) => form.setValue(meta.path, list);
  const canRemove = minItems === undefined || raw.length > minItems;
  const canAdd = maxItems === undefined || raw.length < maxItems;

  return (
    <Tracked meta={meta} extras={extras} span={spanClass(form.columns, meta.ui, 2)} placement="top">
      <Field
        as="group"
        label={meta.label}
        required={marked(meta, Array.isArray(value) && value.length > 0)}
        annotation={chrome.annotation}
        description={withNotes(chrome.description, extras.notes)}
        error={extras.error}
      >
        <div className="flex flex-col gap-1.5">
          {raw.map((entry, index) => (
            <div key={synced.ids[index]} className="flex gap-1.5">
              <Input
                className="min-w-0 flex-1 font-mono"
                autoComplete="off"
                spellCheck={false}
                aria-label={`${meta.label} ${index + 1}`}
                disabled={form.disabled}
                value={displayValue(entry)}
                onChange={(event) => {
                  const copy = raw.slice();
                  copy[index] = event.currentTarget.value;
                  write(copy);
                }}
              />
              <Button
                variant="ghost"
                aria-label={`Remove ${meta.label} ${index + 1}`}
                disabled={form.disabled || !canRemove}
                onClick={() => {
                  setRows({ ids: synced.ids.filter((_, i) => i !== index), next: synced.next });
                  write(raw.filter((_, i) => i !== index));
                }}
              >
                ×
              </Button>
            </div>
          ))}
          <Button
            className="self-start"
            aria-label={`Add ${meta.label}`}
            disabled={form.disabled || !canAdd}
            onClick={() => {
              setRows({ ids: [...synced.ids, synced.next], next: synced.next + 1 });
              write([...raw, ""]);
            }}
          >
            Add
          </Button>
        </div>
      </Field>
    </Tracked>
  );
}
