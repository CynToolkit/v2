# @pipelab/cli (The Engine)

The standalone engine of Pipelab. It provides workflow execution and serves as the backend for the desktop app.

```sh
npm install --global @pipelab/cli
pipelab --help
```

Documentation: <https://docs.pipelab.app>

## Telemetry

Usage reports are **off by default**. The first time you run a command in a terminal, the CLI asks
whether to allow them (the default is no) and nothing is sent before you answer. It does not ask in
CI, with `--json` or `--no-prompt`, or without a terminal, and reporting then stays off.

The answer is shared with Pipelab Desktop on the same machine: change it there in **Settings →
General → Usage and crash reports**. `PIPELAB_TELEMETRY=1` opts in without being asked.
`DO_NOT_TRACK=1` or `PIPELAB_TELEMETRY=0` always turns reporting off, whatever else is set.

A report holds the name of the command that ran (`run`, for example), never its arguments or option
values. It goes to PostHog's European Union region. See
[Privacy and usage reports](https://docs.pipelab.app/guide/privacy).

Versions `2.0.0-beta.48` and earlier sent reports without asking, so upgrade to a newer version.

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

### Pair an editor with an agent

Run `pipelab serve` on the machine that will run your workflows. In an editor
served from another origin (the hosted editor at `https://editor.pipelab.app`,
or one named with `--allowed-origin`), select **Connect an agent**, enter the
agent's address (`http://127.0.0.1:33753`, or the `https://` address of a remote
agent behind a reverse proxy) and select **Connect**. Compare the code the
editor shows with the one the agent prints, then press `y` in the terminal or
run `pipelab pair approve`. You approve a browser once; it reconnects by itself
afterwards. `pipelab pair` lists the requests and paired editors, `pipelab pair
deny <request>` declines one and `pipelab pair revoke <editor>` removes an
editor and ends its open connection. See the CLI reference for how it stays
safe. For a CLI-served local UI, plain `pipelab serve` needs no pairing.
