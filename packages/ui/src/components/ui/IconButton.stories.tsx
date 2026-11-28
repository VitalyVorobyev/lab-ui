import type { Meta, StoryObj } from "@storybook/react-vite";
import { AlignCenter, AlignLeft, AlignRight, Bold, Crosshair, Grid3x3, Hand, Italic, MousePointer2, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import { DensityProvider } from "./Density";
import { IconButton, IconToggleGroup } from "./IconButton";

const meta = {
  title: "ui/IconButton",
  component: IconButton,
  parameters: {
    docs: {
      description: {
        component: `An action or toggle that is only an icon. The **label is required**: it is the accessible name and the tooltip, so a sighted and a screen-reader user read the same words.

**Use** it in dense toolbars and panel headers, where a text button would spend the row. The general rule for tool surfaces is icon + tooltip; keep text buttons for the one primary action of a dialog or form.

\`shortcut\` adds a key cap to the tooltip (display only). \`pressed\` makes it a toggle. Variants and sizes match \`Button\`; \`ghost\` is the default.

**Don't** use it for an icon nobody would recognise (use a \`Button\` with text), or for a navigation (use \`ButtonLink\`). A disabled button shows no tooltip.

**Accessibility**: a native \`<button>\` named by \`aria-label\`; toggles expose \`aria-pressed\`; shortcuts expose \`aria-keyshortcuts\`. Needs a \`TooltipProvider\` above it.`,
      },
    },
  },
  args: { label: "Reset view", icon: <RotateCcw />, onClick: fn() },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, args }) => {
    const button = canvas.getByRole("button", { name: "Reset view" });
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

export const TooltipWithShortcut: Story = {
  args: { shortcut: "R", hint: "Back to fit" },
  play: async ({ canvas }) => {
    const button = canvas.getByRole("button", { name: "Reset view" });
    await expect(button).toHaveAttribute("aria-keyshortcuts", "R");
    await userEvent.hover(button);
    const body = within(button.ownerDocument.body);
    await waitFor(() => expect(body.getAllByText("Back to fit").length).toBeGreaterThan(0));
  },
};

export const Variants: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <IconButton {...args} variant="primary" label="Primary" />
      <IconButton {...args} variant="secondary" label="Secondary" />
      <IconButton {...args} variant="ghost" label="Ghost" />
      <IconButton {...args} variant="danger" label="Delete" icon={<Trash2 />} />
    </div>
  ),
};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <IconButton {...args} size="sm" label="Small" />
      <IconButton {...args} size="md" label="Medium" />
      <DensityProvider value="compact">
        <IconButton {...args} label="Compact density" />
      </DensityProvider>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Small" })).toHaveClass("size-7");
    await expect(canvas.getByRole("button", { name: "Medium" })).toHaveClass("size-8");
    await expect(canvas.getByRole("button", { name: "Compact density" })).toHaveClass("size-7");
  },
};

export const Toggle: Story = {
  render: (args) => {
    const [on, setOn] = useState(false);
    return <IconButton {...args} label="Show grid" icon={<Grid3x3 />} pressed={on} onClick={() => setOn(!on)} />;
  },
  play: async ({ canvas }) => {
    const button = canvas.getByRole("button", { name: "Show grid" });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(button).toHaveAttribute("data-state", "on");
  },
};

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole("button", { name: "Reset view" })).toBeDisabled();
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};

const TOOLS = [
  { value: "select", label: "Select", icon: <MousePointer2 />, shortcut: "V" },
  { value: "pan", label: "Pan", icon: <Hand />, shortcut: "H" },
  { value: "measure", label: "Measure", icon: <Crosshair />, shortcut: "M" },
];

/** A tool picker: exactly one is on. */
export const ToggleGroupSingle: Story = {
  render: () => {
    const [value, setValue] = useState("select");
    return <IconToggleGroup aria-label="Tool" items={TOOLS} value={value} onValueChange={setValue} />;
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "Tool" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Pan" }));
    await expect(canvas.getByRole("button", { name: "Pan" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "false");
    // Pressing the chosen one keeps it.
    await userEvent.click(canvas.getByRole("button", { name: "Pan" }));
    await expect(canvas.getByRole("button", { name: "Pan" })).toHaveAttribute("aria-pressed", "true");
  },
};

/** Text-style toggles: each on its own. Uncontrolled. */
export const ToggleGroupMultiple: Story = {
  render: () => (
    <IconToggleGroup
      type="multiple"
      aria-label="Text style"
      defaultValue={["bold"]}
      items={[
        { value: "bold", label: "Bold", icon: <Bold /> },
        { value: "italic", label: "Italic", icon: <Italic /> },
      ]}
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Italic" }));
    await expect(canvas.getByRole("button", { name: "Italic" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Bold" }));
    await expect(canvas.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "false");
  },
};

export const ToggleGroupKeyboard: Story = {
  render: () => (
    <IconToggleGroup
      aria-label="Align"
      defaultValue="left"
      onValueChange={fn()}
      items={[
        { value: "left", label: "Left", icon: <AlignLeft /> },
        { value: "center", label: "Center", icon: <AlignCenter />, disabled: true },
        { value: "right", label: "Right", icon: <AlignRight /> },
      ]}
    />
  ),
  play: async ({ canvas }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Left" })).toHaveFocus();
    // The disabled middle item is skipped.
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("button", { name: "Right" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("button", { name: "Right" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard("{Home}");
    await expect(canvas.getByRole("button", { name: "Left" })).toHaveFocus();
  },
};

export const ToggleGroupSizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <IconToggleGroup aria-label="Tool sm" size="sm" defaultValue="select" items={TOOLS} />
      <IconToggleGroup aria-label="Tool md" size="md" defaultValue="select" items={TOOLS} />
    </div>
  ),
};
