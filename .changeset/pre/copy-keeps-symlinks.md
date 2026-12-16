---
"@pipelab/workflow-runtime": patch
---

Copying a folder keeps its symlinks as they are. A macOS app copied into a bundle no longer ends up with framework links pointing at the build folder, which made the bundle's hooks fail and the app unusable once moved.
