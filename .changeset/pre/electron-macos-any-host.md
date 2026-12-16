---
"@pipelab/providers": patch
---

Build the Electron macOS targets on any host. They used to be skipped on Windows and Linux, but an unsigned macOS package does not need a Mac; signing and notarization still do and are not done by Pipelab.
