---
"@vitavision/three-react": minor
---

`SceneCanvas` and `Robot` can now draw a lit, realistic cell. Every new prop is optional; left out, the scene looks exactly as before.

`SceneCanvas`:

- `shadows`: `true` turns on shadow mapping, with edges filtered by each light's `shadow.radius`; `"soft"` uses variance shadow maps for wide, blurred penumbrae (`shadow.radius`, `shadow.blurSamples`). Shadows also need a light with `castShadow` and meshes that cast or receive them. With `"soft"`, three.js draws every receiving mesh into the shadow map as well, so a receiver casts even when `castShadow` is `false`.
- `environment="room"` lights the scene with a studio room built on the GPU (nothing is fetched); `environmentIntensity` scales it. It sets the scene's environment only, not its background, and is freed when the canvas unmounts or the prop goes back to `"none"`.
- `toneMapping` (`"aces"`, the default, `"neutral"` or `"none"`) and `exposure`.
- `background`: any CSS colour, instead of the theme's background.
- `lighting="none"` drops the built-in ambient and key lights, for a scene that brings its own. The built-in lights never cast shadows.

`Robot`:

- `materials="source"` keeps the materials of the mesh files (colours, metalness, textures) instead of the one theme material. Changing it reloads the meshes.
- `castShadow` and `receiveShadow` set the shadow flags of the link meshes.
- `decorate(link, object)` is called once for each loaded link mesh, after it is attached and its material set, for example to add texture coordinates or textures. A new function does not reload the meshes.
