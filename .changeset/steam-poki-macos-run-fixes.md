---
"@pipelab/providers": patch
---

Steam uploads that run together no longer overwrite each other's build scripts (each writes to its own folder) and take turns on SteamCMD, so a Windows upload can no longer build the Linux depot. An Access Denied or Invalid Parameter from Steam is now named as such. Poki renews its short-lived access token before uploading, which fixes uploads that failed with `ECONNRESET`. The Electron build for macOS ARM64 no longer crashes on Linux and Windows hosts: the app is left unsigned there.
