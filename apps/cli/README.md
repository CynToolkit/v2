# @pipelab/cli (The Engine)

The standalone engine of Pipelab. It provides workflow execution and serves as the backend for the desktop app.

## ⚙️ Core Roles

1.  **WebSocket Server**: When started with `serve`, it acts as a backend for the `@pipelab/ui`, handling workflow execution, real-time logging, and state synchronization.
2.  **Workflow runner**: The `workflow` commands list, inspect, and execute saved Release workflows without the desktop UI.
3.  **Plugin Host**: Manages the execution context for all Pipelab plugins.

## 🛠️ Development

### Setup

The CLI requires Supabase variables to be "baked in" during the build process. Ensure your root `.env` is populated before building or running `pnpm dev`.

### Commands

```bash
pnpm dev        # Start the server in development mode
pnpm build      # Generate the production CJS bundle
pnpm pkg        # Create a standalone executable in the /bin folder
```

### Integration sign-in

```bash
pipelab settings integrations steam login
pipelab settings integrations poki login
```

Steam asks for the account username, then runs SteamCMD in the current terminal so you can enter the password and Steam Guard code. Poki prints a sign-in link and saves the returned token for Pipelab. If the server has no browser, open the link elsewhere, then paste the final browser URL into the waiting command. Neither command uploads a build. Both accept `--user-data <path>` to use a custom Pipelab data directory.

### Pair with the hosted editor

On the computer running your browser, run `pipelab serve --mode pairing`
in an interactive terminal. Open the hosted editor (an editor build with the hosted startup policy; use
`--allowed-origin` when it is not served from `https://editor.pipelab.app`), select
**Connect an agent** in the notice at the top, paste the token printed by the
CLI and select **Connect**. If the browser
asks, grant local-network access. This mode binds to `127.0.0.1:33753`, accepts
only the exact hosted origin (`--allowed-origin` for another editor build), and rejects new connections after five minutes.
Existing connections remain open until disconnected or the CLI is stopped; if
the agent disconnects, run the command again for a new token.
Do not share the token, record it, or forward the port. This does not connect
a browser to an agent on another computer. For CLI-served local UI, continue
to use plain `pipelab serve`.
