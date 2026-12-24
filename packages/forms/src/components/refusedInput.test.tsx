import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { JsonSchema } from "../api/schemaNode";
import { SchemaValueForm } from "./SchemaValueForm";

afterEach(cleanup);

const SCHEMA: JsonSchema = {
  type: "object",
  required: ["dt_s", "count", "gain"],
  properties: {
    dt_s: { type: "number", minimum: 0.001, maximum: 0.1 },
    count: { type: "integer", minimum: 1 },
    gain: { type: "number", exclusiveMinimum: 0, exclusiveMaximum: 2 },
    tags: { type: "array", items: { type: "number" } },
  },
};
const VALUE = { dt_s: 0.01, count: 3, gain: 1 };

let replace: (next: unknown) => void;

/** An app that owns the value, and can replace it from outside the form. */
function App({ spy, ...props }: Partial<ComponentProps<typeof SchemaValueForm>> & { spy?: (next: unknown) => void }) {
  const [value, setValue] = useState<unknown>(props.value ?? VALUE);
  useEffect(() => {
    replace = setValue;
  }, []);
  return (
    <SchemaValueForm
      schema={SCHEMA}
      {...props}
      value={value}
      onValueChange={(next) => {
        spy?.(next);
        setValue(next);
      }}
    />
  );
}

const field = (name: string) => screen.getByRole<HTMLInputElement>("spinbutton", { name });

function typeAndLeave(name: string, text: string) {
  fireEvent.focus(field(name));
  fireEvent.change(field(name), { target: { value: text } });
  fireEvent.blur(field(name));
}

describe("a refused number", () => {
  it.each([
    ["Dt s", "5", "Must be ≤ 0.1"],
    ["Dt s", "0", "Must be ≥ 0.001"],
    ["Count", "2.5", "Must be a whole number"],
    ["Gain", "0", "Must be > 0"],
    ["Gain", "2", "Must be < 2"],
  ])("stays in %s with its message when the field is left: %s", (name, text, message) => {
    const spy = vi.fn();
    render(<App spy={spy} />);
    typeAndLeave(name, text);

    expect(field(name).value).toBe(text);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(message);
    expect(field(name).getAttribute("aria-invalid")).toBe("true");
    expect(field(name).getAttribute("aria-describedby")?.split(" ")).toContain(alert.id);
    expect(spy).not.toHaveBeenCalled();
  });

  it("goes when the person corrects it, on a second visit too", () => {
    const spy = vi.fn();
    render(<App spy={spy} />);
    typeAndLeave("Dt s", "5");
    fireEvent.focus(field("Dt s"));
    expect(field("Dt s").value).toBe("5");
    fireEvent.change(field("Dt s"), { target: { value: "0.05" } });
    fireEvent.blur(field("Dt s"));

    expect(spy).toHaveBeenLastCalledWith({ ...VALUE, dt_s: 0.05 });
    expect(field("Dt s").value).toBe("0.05");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field("Dt s").getAttribute("aria-invalid")).toBeNull();
  });

  it("goes when the value changes from outside, and stays when another field is edited", () => {
    render(<App />);
    typeAndLeave("Dt s", "5");
    typeAndLeave("Count", "4");
    expect(field("Dt s").value).toBe("5");
    act(() => replace({ ...VALUE, dt_s: 0.02 }));
    expect(field("Dt s").value).toBe("0.02");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("can be reset to a baseline that the value has not left", () => {
    const onRefusedChange = vi.fn();
    render(<App baseline={VALUE} onRefusedChange={onRefusedChange} />);
    expect(screen.queryByRole("button", { name: "Reset Dt s to baseline" })).toBeNull();
    typeAndLeave("Dt s", "5");
    fireEvent.click(screen.getByRole("button", { name: "Reset Dt s to baseline" }));
    expect(field("Dt s").value).toBe("0.01");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Reset Dt s to baseline" })).toBeNull();
    expect(onRefusedChange).toHaveBeenLastCalledWith([]);
  });

  it("does not follow to another variant that has a field of the same name", () => {
    const variant = (kind: string): JsonSchema => ({
      type: "object",
      required: ["kind", "radius"],
      properties: { kind: { const: kind }, radius: { type: "integer", minimum: 1, default: 3 } },
    });
    const schema: JsonSchema = { type: "object", required: ["fit"], properties: { fit: { oneOf: [variant("a"), variant("b")] } } };
    render(<App schema={schema} value={{ fit: { kind: "a", radius: 3 } }} />);
    typeAndLeave("Radius", "0");
    fireEvent.click(screen.getByRole("radio", { name: "b" }));
    expect(field("Radius").value).toBe("3");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("onRefusedChange", () => {
  it("names the fields that hold a refused input, sorted, and only when that changes", () => {
    const onRefusedChange = vi.fn();
    render(<App value={{ ...VALUE, tags: [1] }} onRefusedChange={onRefusedChange} />);
    expect(onRefusedChange).not.toHaveBeenCalled();

    typeAndLeave("Dt s", "5");
    typeAndLeave("Dt s", "6");
    expect(onRefusedChange.mock.calls).toEqual([[["dt_s"]]]);
    typeAndLeave("Count", "2.5");
    expect(onRefusedChange).toHaveBeenLastCalledWith(["count", "dt_s"]);
    fireEvent.change(screen.getByRole("textbox", { name: "Tags" }), { target: { value: "[1" } });
    expect(onRefusedChange).toHaveBeenLastCalledWith(["count", "dt_s", "tags"]);

    typeAndLeave("Dt s", "0.05");
    fireEvent.change(screen.getByRole("textbox", { name: "Tags" }), { target: { value: "[1, 2]" } });
    expect(onRefusedChange).toHaveBeenLastCalledWith(["count"]);
    typeAndLeave("Count", "2");
    expect(onRefusedChange).toHaveBeenLastCalledWith([]);
  });

  it("drops a field that is no longer shown", () => {
    const onRefusedChange = vi.fn();
    const view = render(<App onRefusedChange={onRefusedChange} />);
    typeAndLeave("Dt s", "5");
    view.rerender(<App onRefusedChange={onRefusedChange} ui={{ fields: { dt_s: { hidden: true } } }} />);
    expect(onRefusedChange).toHaveBeenLastCalledWith([]);
  });
});
