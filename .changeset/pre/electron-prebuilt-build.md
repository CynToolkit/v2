---
"@pipelab/shared": patch
"@pipelab/providers": patch
"@pipelab/ui": patch
---

Add a hidden Electron (prebuilt) build that downloads a prebuilt Electron package from a GitHub release and makes it the project's own without running Electron Forge: the web app, settings, executable name, icon, version resources and bundle metadata are written into a copy, on any host. Producers can now be marked hidden so the New build list does not offer them.
