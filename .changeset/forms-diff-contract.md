---
"@vitavision/forms": patch
---

`diffPaths` again reports an object that one side lacks as one path, as before 0.9.1: a patch built from it writes `block = null` to remove the block, and 0.9.1's leaf-by-leaf paths broke that. `SchemaValueForm` keeps 0.9.1's marks: it compares leaf by leaf on its own, so the field the first edit created inside an implicit block still has its own reset.
