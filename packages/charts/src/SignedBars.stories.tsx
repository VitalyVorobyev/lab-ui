import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { SignedBars, type SignedBarRow } from "./SignedBars";

function row(label: string, rotation: number, translation: number, focal: number, rest: Partial<SignedBarRow> = {}): SignedBarRow {
  return {
    label,
    segments: [
      { name: "rotation", value: rotation },
      { name: "translation", value: translation },
      { name: "focal length", value: focal },
    ],
    ...rest,
  };
}

const CAUSES: SignedBarRow[] = [
  row("all causes", 520, -80, 30),
  row("bracket", 610, -45, 0, { note: "the camera's mount" }),
  row("lens barrel", 15, -10, 120),
  row("base plate", -105, -25, -90),
];

const meta = {
  title: "charts/SignedBars",
  component: SignedBars,
  parameters: {
    docs: {
      description: {
        component: `Signed contributions: what pushes a sum up, what pulls it down, and where it ends. Positive segments
stack to the right of zero and negative ones to the left, in draw order, on one scale for all rows. The diamond
under a bar marks the total, and a whisker its interval.

**Use** it for an error budget, a cost change or any sum whose parts partly cancel. **Don't** use it for parts of a
known total that all have one sign (\`StackedBars\`), or for values over time (\`LineChart\`).

- **Units:** \`format\` writes a value's size with its unit; the chart adds the sign.
- **Scale:** it always holds zero and everything drawn. \`domain\` can only widen it, to give two charts the same scale.
- **Colour** follows a segment's name through all rows.
- **Missing values:** a non-finite segment draws nothing and reads \`—\`, and so does a total that would have been
  summed from it. Give \`total\` if you know it.

**Accessibility**: the rows are a \`role="table"\` named by \`label\`. Each \`row\` has a \`rowheader\`, a cell with
the total and its interval, and a cell with every segment's name and signed value, so nothing depends on colour or on
bar lengths. Hovering a mark shows its name and value.`,
      },
    },
  },
  args: { label: "Error by cause", rows: CAUSES, format: (size) => `${size.toFixed(0)} µm` },
} satisfies Meta<typeof SignedBars>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Contributions: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: "Error by cause" })).toBeInTheDocument();
    await expect(canvas.getByText("+470 µm")).toBeInTheDocument();
    await expect(canvas.getByRole("cell", { name: "rotation +520 µm · translation −80 µm · focal length +30 µm" })).toBeInTheDocument();
  },
};

/** An asymmetric interval, one that spans zero, and a total that is not the plain sum. */
export const WithIntervals: Story = {
  args: {
    rows: [
      row("all causes", 520, -80, 30, { interval: [310, 690] }),
      row("lens barrel", 15, -10, 120, { interval: [60, 150] }),
      row("base plate", -105, 85, -20, { interval: [-120, 45] }),
      row("with coupling", 400, -120, 60, { note: "total from the full model", total: 290, interval: [220, 380] }),
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("(−120 µm to +45 µm)")).toBeInTheDocument();
  },
};

export const OneSigned: Story = {
  args: { rows: [row("bracket", -310, -45, -20), row("lens barrel", -15, -10, -120)] },
};

/** Nothing contributes: zero stays in the middle, and the values are written as zeros. */
export const AllZero: Story = {
  args: { rows: [row("bracket", 0, 0, 0), row("lens barrel", 0, 0, 0)] },
};

/** A part without a value is not a zero: it reads `—`, and so does the sum. */
export const MissingValue: Story = {
  args: { rows: [row("bracket", 310, Number.NaN, 20), row("lens barrel", 15, -10, 120)] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("cell", { name: "rotation +310 µm · translation — · focal length +20 µm" })).toBeInTheDocument();
  },
};

export const Narrow: Story = {
  args: {
    rows: [
      row("all causes", 520, -80, 30, { interval: [310, 690] }),
      row("bracket_to_base_plate_interface", 610, -45, 0, { note: "the camera's mount", interval: [480, 650] }),
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ width: 328 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const table = canvas.getByRole("table");
    await expect(table.scrollWidth).toBeLessThanOrEqual(table.clientWidth);
  },
};

export const Empty: Story = { args: { rows: [] } };
