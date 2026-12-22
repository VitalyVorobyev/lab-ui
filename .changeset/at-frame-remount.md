---
"@vitavision/three-react": patch
---

`AtFrame` keeps its content in the scene when `FrameTree` gets a new `baked`. React Three Fiber's
portal, given another container, mounted the content into the previous frame tree, so it vanished.
The content of `AtFrame` now mounts anew for every new `baked`.
