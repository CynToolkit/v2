---
"@pipelab/core-node": patch
"@pipelab/shared": patch
"@pipelab/ui": patch
---

When the operating system credential store is unavailable, saving a connection with passwords, tokens or API keys now asks for confirmation before storing them unencrypted, instead of doing it silently. Cancelling saves nothing.
