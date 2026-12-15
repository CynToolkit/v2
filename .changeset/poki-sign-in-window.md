---
"@pipelab/providers": patch
"@pipelab/core-node": patch
"@pipelab/shared": patch
"@pipelab/ui": patch
---

Testing a Poki connection now signs in from a window in the app: it shows Poki's sign-in link with Copy and Open buttons, opens it for you, and accepts the address the browser ends on when you paste it. It continues by itself when the browser is on the same computer as Pipelab, and works when the browser is on another device or Pipelab runs on a server with no display. Connection tests can now ask the person something while they run.
