---
"@vitavision/charts": patch
---

New `SignedBars`, for a sum whose parts have both signs, such as an error budget. Each row stacks its positive `segments` to the right of zero and its negative ones to the left, and all rows share one scale. A diamond under the bar marks the total, with a whisker for an optional `interval`.

```tsx
<SignedBars
  label="Error by cause"
  format={(size) => `${size.toFixed(0)} µm`}
  rows={[
    {
      label: "all causes",
      segments: [
        { name: "rotation", value: 520 },
        { name: "translation", value: -80 },
      ],
      interval: [310, 560],
    },
  ]}
/>
```

`format` gets a value's size and the chart writes the sign. The same segment name has the same colour in every row. A value that is not finite draws nothing and reads `—`, as does a total that would have been summed from it.
