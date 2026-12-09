---
"@pipelab/providers": minor
"@pipelab/shared": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
---

Export Construct projects with Construct's own desktop exports (Windows WebView2, macOS WKWebView, Linux CEF) next to the web export, with a target for each architecture folder of the Windows (x64, arm64, ia32) and Linux (x64, arm64, arm) exports, and use them as the default desktop build for Construct sources. Electron stays available for sources with no desktop export of their own.

Remove the Tauri provider and its bundled asset. Workflows that contain a Tauri build no longer plan; switch them to Electron or to the engine's own desktop export.

Add an Existing build engine that tags a folder you built yourself with its platform and architecture, so Steam and the other destinations accept it.
