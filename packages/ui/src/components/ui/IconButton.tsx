/*
 * An action or toggle that is only an icon, named and explained by its tooltip.
 *
 * The icon-first spelling of `Button` for dense toolbars: the label is not shown, it is the
 * accessible name and the tooltip, so the two can never disagree. The look is the stage
 * toolbar's — a quiet square that tints with the accent while pressed.
 */

import type { ComponentProps, ReactNode } from "react";
import { useRef, useState } from "react";

import { type ButtonSize, type ButtonVariant, buttonClasses } from "./Button";
import { byDensity, useDensity } from "./Density";
import { Kbd } from "./Kbd";
import { Tooltip } from "./Tooltip";
import { cn } from "./cn";

/** The square box of each size: `sm` 28 px, `md` 32 px — the heights of `Button`. */
const BOX_CLASSES: Record<ButtonSize, string> = {
  sm: "size-7 p-0 [&>svg]:size-4",
  md: "size-8 p-0 [&>svg]:size-4",
};

/** What the tooltip shows: the label, an optional hint line, an optional key cap. */
function TipContent({ label, hint, shortcut }: { label: string; hint?: ReactNode; shortcut?: string | undefined }) {
  return (
    <span className="flex items-center gap-2">
      <span>
        <span className="font-medium">{label}</span>
        {hint !== undefined && <span className="block text-fg-muted">{hint}</span>}
      </span>
      {shortcut && <Kbd>{shortcut}</Kbd>}
    </span>
  );
}

/**
 * An icon-only button. `label` is its accessible name *and* its tooltip, so it is required;
 * `shortcut` adds a key cap to the tooltip and `aria-keyshortcuts`. `pressed` makes it a
 * toggle (`aria-pressed`, `data-state="on"` / `"off"`).
 *
 * Needs a `TooltipProvider` above it. Takes every `<button>` prop, `ref` included. A
 * disabled button shows no tooltip (browsers send it no pointer events), so say why in the
 * surrounding UI when the reason is not obvious.
 */
export function IconButton({
  label,
  icon,
  hint,
  shortcut,
  pressed,
  variant = "ghost",
  size,
  type = "button",
  className,
  ...rest
}: Omit<ComponentProps<"button">, "children" | "title" | "aria-label" | "aria-pressed"> & {
  /** The accessible name, also the tooltip's text. */
  label: string;
  /** The icon, decorative (`aria-hidden`). Sized to 16 px. */
  icon: ReactNode;
  /** A second tooltip line after the label, e.g. why it is the way it is. */
  hint?: ReactNode;
  /** The key that does the same, shown in the tooltip. Display only: binding it is yours. */
  shortcut?: string | undefined;
  /** A toggle's state; omit for a plain action. */
  pressed?: boolean | undefined;
  /** Same variants as `Button`. Defaults to `ghost`, the toolbar look. */
  variant?: ButtonVariant | undefined;
  /** Defaults to the density in force — `md` comfortable, `sm` compact. */
  size?: ButtonSize | undefined;
}) {
  const density = useDensity();
  const resolved = size ?? byDensity(density, "md", "sm");
  return (
    <Tooltip content={<TipContent label={label} hint={hint} shortcut={shortcut} />}>
      <button
        {...rest}
        type={type}
        aria-label={label}
        aria-keyshortcuts={shortcut}
        aria-pressed={pressed}
        data-variant={variant}
        data-state={pressed === undefined ? undefined : pressed ? "on" : "off"}
        className={buttonClasses({
          variant,
          size: resolved,
          className: cn(
            BOX_CLASSES[resolved],
            pressed && variant === "ghost" && "bg-signal/15 text-signal hover:bg-signal/20 hover:text-signal",
            className,
          ),
        })}
      >
        <span aria-hidden className="contents">
          {icon}
        </span>
      </button>
    </Tooltip>
  );
}

/** One item of an `IconToggleGroup`. */
export interface IconToggleItem {
  /** Its identity, reported through `onValueChange`. */
  value: string;
  /** The accessible name and tooltip text. */
  label: string;
  /** The icon, decorative. */
  icon: ReactNode;
  /** A key that does the same, shown in the tooltip. */
  shortcut?: string | undefined;
  /** Blocks this item only. */
  disabled?: boolean | undefined;
}

type GroupCommon = {
  /** The items, in order. */
  items: readonly IconToggleItem[];
  /** Names the group. */
  "aria-label": string;
  /** Defaults to the density in force. */
  size?: ButtonSize | undefined;
  /** Blocks every item. */
  disabled?: boolean | undefined;
  /** Merged onto the group with `cn`. */
  className?: string | undefined;
};

/** Props of `IconToggleGroup`: one selected value, or any number. */
export type IconToggleGroupProps = GroupCommon &
  (
    | {
        /** One item at a time. Selecting the selected one keeps it (`""` means none). */
        type?: "single" | undefined;
        value?: string | undefined;
        defaultValue?: string | undefined;
        onValueChange?: ((value: string) => void) | undefined;
      }
    | {
        /** Any subset. */
        type: "multiple";
        value?: readonly string[] | undefined;
        defaultValue?: readonly string[] | undefined;
        onValueChange?: ((value: string[]) => void) | undefined;
      }
  );

/**
 * A strip of icon toggles — a tool picker, a view-mode switch, text-style toggles — each
 * named by its tooltip. `type="single"` (the default) keeps exactly the chosen item
 * pressed; `type="multiple"` lets each toggle on its own. Controlled with `value` or
 * uncontrolled with `defaultValue`.
 *
 * Each item is a button with `aria-pressed` inside a `role="group"`. One item is a tab stop
 * (the pressed one, else the first); Arrow keys, Home and End move focus along the strip.
 * Needs a `TooltipProvider` above it.
 */
export function IconToggleGroup(props: IconToggleGroupProps) {
  const { items, size, disabled = false, className, "aria-label": ariaLabel } = props;
  const multiple = props.type === "multiple";
  const density = useDensity();
  const resolved = size ?? byDensity(density, "md", "sm");
  const [internal, setInternal] = useControllable(props.value, props.defaultValue);
  const selected: readonly string[] = toArray(internal);
  const stripRef = useRef<HTMLDivElement>(null);

  const toggle = (value: string) => {
    if (props.type === "multiple") {
      const next = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value];
      setInternal(next);
      props.onValueChange?.(next);
    } else {
      if (selected.includes(value)) return;
      setInternal(value);
      props.onValueChange?.(value);
    }
  };

  const enabled = items.filter((item) => !item.disabled && !disabled);
  const stop = enabled.find((item) => selected.includes(item.value)) ?? enabled[0];

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(stripRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0 || buttons.length === 0) return;
    event.preventDefault();
    const target =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (at + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[target]?.focus();
  };

  return (
    <div
      ref={stripRef}
      role="group"
      aria-label={ariaLabel}
      data-type={multiple ? "multiple" : "single"}
      data-disabled={disabled ? "" : undefined}
      onKeyDown={onKeyDown}
      className={cn("inline-flex shrink-0 items-center gap-0.5 rounded-control border border-line-strong bg-raised p-0.5", className)}
    >
      {items.map((item) => (
        <IconButton
          key={item.value}
          label={item.label}
          icon={item.icon}
          shortcut={item.shortcut}
          size={resolved}
          pressed={selected.includes(item.value)}
          disabled={disabled || item.disabled}
          tabIndex={stop?.value === item.value ? 0 : -1}
          onClick={() => toggle(item.value)}
          className={cn("rounded-[0.3rem]", selected.includes(item.value) && "bg-surface text-signal shadow-sm")}
        />
      ))}
    </div>
  );
}

function toArray(value: string | readonly string[] | undefined): readonly string[] {
  if (value === undefined || value === "") return [];
  return typeof value === "string" ? [value] : value;
}

/** Minimal controlled/uncontrolled state: `value` wins when given. */
function useControllable<T>(value: T | undefined, defaultValue: T | undefined) {
  const [state, setState] = useState<T | undefined>(defaultValue);
  return [value !== undefined ? value : state, setState] as const;
}
