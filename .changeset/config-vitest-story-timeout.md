---
"@vitavision/config-vitest": minor
---

`runStories` reads a story's `parameters.testTimeout` (milliseconds) and uses it as that story's test timeout, so a story that is slow on a software GPU can ask for more time without raising it for every story.
