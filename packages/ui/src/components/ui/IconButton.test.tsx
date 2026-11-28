import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { IconButton, IconToggleGroup } from "./IconButton";
import { TooltipProvider } from "./Tooltip";

afterEach(cleanup);

const wrap = (node: React.ReactNode) => render(<TooltipProvider>{node}</TooltipProvider>);

describe("IconButton", () => {
  it("is named by its label and sized like Button", () => {
    wrap(<IconButton label="Reset" icon={<svg />} size="md" />);
    const button = screen.getByRole("button", { name: "Reset" });
    expect(button.classList.contains("size-8")).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBeNull();
  });

  it("sm is 28 px", () => {
    wrap(<IconButton label="Reset" icon={<svg />} size="sm" />);
    expect(screen.getByRole("button").classList.contains("size-7")).toBe(true);
  });

  it("exposes pressed state and the shortcut", () => {
    wrap(<IconButton label="Grid" icon={<svg />} pressed shortcut="G" />);
    const button = screen.getByRole("button", { name: "Grid" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("data-state")).toBe("on");
    expect(button.getAttribute("aria-keyshortcuts")).toBe("G");
  });
});

const ITEMS = [
  { value: "a", label: "A", icon: <svg /> },
  { value: "b", label: "B", icon: <svg /> },
  { value: "c", label: "C", icon: <svg />, disabled: true },
];

describe("IconToggleGroup", () => {
  it("single: reports the chosen value and keeps one pressed", () => {
    const onValueChange = vi.fn();
    wrap(<IconToggleGroup aria-label="G" items={ITEMS} defaultValue="a" onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole("button", { name: "B" }));
    expect(onValueChange).toHaveBeenCalledWith("b");
    expect(screen.getByRole("button", { name: "A" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "B" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it("multiple: toggles independently", () => {
    const onValueChange = vi.fn();
    wrap(<IconToggleGroup type="multiple" aria-label="G" items={ITEMS} defaultValue={["a"]} onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole("button", { name: "B" }));
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b"]);
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    expect(onValueChange).toHaveBeenLastCalledWith(["b"]);
  });

  it("controlled: the value prop wins", () => {
    wrap(<IconToggleGroup aria-label="G" items={ITEMS} value="b" />);
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    expect(screen.getByRole("button", { name: "B" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("has one tab stop, on the pressed item; arrows skip disabled items", () => {
    wrap(<IconToggleGroup aria-label="G" items={ITEMS} value="b" />);
    expect(screen.getByRole("button", { name: "B" }).tabIndex).toBe(0);
    expect(screen.getByRole("button", { name: "A" }).tabIndex).toBe(-1);
    screen.getByRole("button", { name: "B" }).focus();
    fireEvent.keyDown(screen.getByRole("group"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "A" }));
    fireEvent.keyDown(screen.getByRole("group"), { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "B" }));
  });
});
