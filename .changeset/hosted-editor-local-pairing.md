---
"@pipelab/constants": minor
"@pipelab/core-node": minor
"@pipelab/shared": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
---

The hosted editor can now work with Pipelab running on your own computer. Run `pipelab serve --pair-hosted-editor` in a terminal, open the editor and paste the pairing token the terminal prints. Select **Connect an agent** in the editor's "agent not connected" notice to open a guided pairing dialog (translated in every language); it tells you what to check when the connection fails and asks for a new token if the agent disconnects. Nothing blocks the editor and nothing connects until you do. Desktop and a CLI-served UI are unchanged: the agent serves the page and connects on its own. The origin and port are configurable (`--hosted-editor-origin`, `--port`, and the `VITE_PIPELAB_HOSTED_ORIGIN` / `VITE_PIPELAB_SERVER_PORT` build variables), so a self-hosted or local editor can pair too. The connection is loopback-only, never starts on its own, and the token expires after five minutes.
