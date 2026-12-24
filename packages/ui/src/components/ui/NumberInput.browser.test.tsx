/*
 * What a number-valued `NumberInput` does with text it refuses, typed with real keys: only a
 * browser tells text that is not a number (`1e`) from an empty field, and both have the value "".
 */

import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { NumberInput, type NumberInputProps } from "./Input";

const reported = vi.fn<(value: number) => void>();
const refused = vi.fn<(refused: number | null) => void>();
const cleared = vi.fn<() => void>();
let replace: (value: number | null) => void;

function Width({ initial = 20, ...props }: { initial?: number | null } & Omit<NumberInputProps, "value">) {
  const [value, setValue] = useState<number | null>(initial);
  useEffect(() => {
    replace = setValue;
  }, []);
  return (
    <>
      <NumberInput
        aria-label="Width"
        min={10}
        max={100}
        {...props}
        value={value}
        onValueChange={(next) => {
          reported(next);
          setValue(next);
        }}
        onClear={() => {
          cleared();
          setValue(null);
        }}
      />
      <button type="button">Elsewhere</button>
    </>
  );
}

const input = () => screen.getByRole<HTMLInputElement>("spinbutton");
const leave = () => userEvent.click(screen.getByRole("button"));

async function type(text: string) {
  await userEvent.tripleClick(input());
  await userEvent.keyboard(`{Backspace}${text}`);
}

beforeEach(() => {
  reported.mockClear();
  refused.mockClear();
  cleared.mockClear();
});
afterEach(cleanup);

describe("without onRefusedChange", () => {
  it("shows the value again on leaving, whatever was refused", async () => {
    render(<Width validate={Number.isInteger} />);
    for (const text of ["7", "20.5"]) {
      await type(text);
      await leave();
      expect(input().value).toBe("20");
      expect(input().getAttribute("aria-invalid")).toBeNull();
    }
    expect(reported).not.toHaveBeenCalled();
  });
});

describe("with onRefusedChange", () => {
  it("keeps a number out of range, reports it once, and takes the correction", async () => {
    render(<Width onRefusedChange={refused} />);
    await type("500");
    // "5" on the way is refused, "50" is not.
    expect(refused.mock.calls).toEqual([[5], [null], [500]]);
    expect(reported.mock.calls).toEqual([[50]]);
    await leave();
    expect(input().value).toBe("500");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(refused).toHaveBeenCalledTimes(3);

    await userEvent.click(input());
    await userEvent.keyboard("{End}{Backspace}");
    await leave();
    expect(input().value).toBe("50");
    expect(input().getAttribute("aria-invalid")).toBeNull();
    expect(refused).toHaveBeenLastCalledWith(null);
  });

  it("refuses what validate refuses", async () => {
    render(<Width validate={Number.isInteger} onRefusedChange={refused} />);
    await type("20.5");
    await leave();
    expect(input().value).toBe("20.5");
    expect(refused).toHaveBeenLastCalledWith(20.5);
  });

  it("refuses text that is not a number on leaving, not while it is typed, and does not take it for empty", async () => {
    render(<Width onRefusedChange={refused} />);
    await type("1e");
    expect(refused).toHaveBeenLastCalledWith(null);
    await leave();
    expect(refused).toHaveBeenLastCalledWith(NaN);
    expect(input().validity.badInput).toBe(true);
    expect(cleared).not.toHaveBeenCalled();

    // Editing it starts over; what follows is judged again.
    await userEvent.click(input());
    await userEvent.keyboard("{End}1");
    await leave();
    expect(input().value).toBe("10");
    expect(reported).toHaveBeenLastCalledWith(10);
    expect(refused).toHaveBeenLastCalledWith(null);
  });

  it("keeps refused text on Enter and restores the value on Escape, after leaving too", async () => {
    render(<Width onRefusedChange={refused} />);
    for (const text of ["500", "1e"]) {
      await type(text);
      const before = input().value;
      await userEvent.keyboard("{Enter}");
      expect(input().value).toBe(before);
      expect(input().getAttribute("aria-invalid")).toBe("true");
      await leave();
      await userEvent.click(input());
      expect(input().getAttribute("aria-invalid")).toBe("true");
      const shown = String(reported.mock.calls.at(-1)?.[0] ?? 20);
      await userEvent.keyboard("{Escape}");
      expect(input().value).toBe(shown);
      expect(input().validity.badInput).toBe(false);
      expect(refused).toHaveBeenLastCalledWith(null);
    }
  });

  it("gives way to a value from outside, to an empty one too", async () => {
    render(<Width onRefusedChange={refused} />);
    await type("7");
    await leave();
    act(() => replace(30));
    expect(input().value).toBe("30");
    expect(refused).toHaveBeenLastCalledWith(null);

    await type("1e");
    await leave();
    act(() => replace(null));
    expect(input().validity.badInput).toBe(false);
    expect(refused).toHaveBeenLastCalledWith(null);
  });

  it("clears refused text that is emptied, and drops it when the rules change to accept it", async () => {
    const view = render(<Width onRefusedChange={refused} />);
    await type("7");
    await type("");
    await leave();
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(input().value).toBe("");

    act(() => replace(20));
    await type("7");
    await leave();
    view.rerender(<Width onRefusedChange={refused} min={5} />);
    expect(input().value).toBe("20");
    expect(refused).toHaveBeenLastCalledWith(null);
  });

  it("does not mistake a late echo of a reported number for a change from outside", async () => {
    // An app that takes the number later than the next key.
    const { rerender } = render(<NumberInput max={100} value={20} onValueChange={reported} onRefusedChange={refused} />);
    await type("500");
    rerender(<NumberInput max={100} value={50} onValueChange={reported} onRefusedChange={refused} />);
    expect(input().value).toBe("500");
    expect(refused).toHaveBeenLastCalledWith(500);
  });
});
