---
"@pipelab/constants": minor
"@pipelab/core-node": minor
"@pipelab/shared": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
---

The hosted editor can now work with Pipelab running on your own computer. Run `pipelab serve --mode pairing` in a terminal, open the editor and paste the pairing token the terminal prints. Select **Connect an agent** in the editor's "agent not connected" notice to open a guided pairing dialog (translated in every language); it tells you what to check when the connection fails and asks for a new token if the agent disconnects. Nothing blocks the editor and nothing connects until you do. Desktop and a CLI-served UI are unchanged: the agent serves the page and connects on its own. `--allowed-origin` names another editor origin for a self-hosted or local build. The connection is loopback-only, never starts on its own, and the token expires after five minutes.
