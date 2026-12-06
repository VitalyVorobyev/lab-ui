---
"@vitavision/three": minor
---

New lighting helpers for realistic, lit scenes:

- `setShadowFlags(roots, { cast, receive })` sets `castShadow` and `receiveShadow` on every mesh under the given objects, for models loaded from files. A flag left out is not changed.
- `createRoomEnvironment(renderer, { blur })` builds a neutral studio room prefiltered for image-based lighting, on the GPU and with nothing fetched. Assign its `texture` to `scene.environment` so metal and glossy materials have something to reflect, and call `dispose()` when the scene goes away.

Nothing existing changes.
