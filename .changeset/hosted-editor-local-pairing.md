---
"@pipelab/constants": minor
"@pipelab/core-node": minor
"@pipelab/shared": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
---

The hosted editor can now work with Pipelab running on your own computer. Run `pipelab serve --pair-hosted-editor` in a terminal, open the editor and paste the pairing token the terminal prints. The editor shows a guided pairing page (translated in every language) until the agent is connected, tells you what to check when the connection fails, and asks for a new token if the agent disconnects. The origin and port are configurable (`--hosted-editor-origin`, `--port`, and the `VITE_PIPELAB_HOSTED_ORIGIN` / `VITE_PIPELAB_SERVER_PORT` build variables), so a self-hosted or local editor can pair too. The connection is loopback-only, never starts on its own, and the token expires after five minutes.
