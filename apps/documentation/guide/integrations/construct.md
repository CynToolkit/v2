# Construct 3

Pipelab can export a Construct project with Construct's own export options: Web (HTML5), Windows (WebView2), macOS (WKWebView) and Linux (CEF). The Release workflow source accepts a `.c3p` project file, and the **Construct** build engine runs the export through a local Chromium browser. Poki consumes the web build; Steam and itch.io take the desktop exports directly.

## Release workflow source

Add **Construct project** as the source, then choose:

| Field             | Requirement          | Default / behavior                                                                                                                               |
| ----------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project file      | Required `.c3p` file | Empty                                                                                                                                            |
| Browser profile   | Required             | A Chromium-based browser profile (Chrome, Edge, Brave, Opera, Vivaldi, ...) that holds your Construct plugins; Pipelab exports with a copy of it |
| Construct account | Optional             | A workflow alias for a Construct Account Connection with username and password fields, to be sure the session is always signed in                |
| Construct version | Optional             | Empty uses the release saved in the project; anything entered is appended as-is to the editor URL                                                |

The source only provides the project and these settings. They are shared by every Construct build in the workflow. Pipelab adds the **Construct** build automatically when a destination needs one, so you normally do not add it yourself. Each export is an application stored as a **directory**, which compatible builds and destinations accept as input.

Exports run in Chromium's full headless mode by default and do not require
Xvfb. Native Workflow tasks can set `headless: false` for visual debugging.

Before Construct's editor code loads, Pipelab seeds the automation-owned
Chromium profile to dismiss the welcome tour, disable **Enable UI animations**
and **Enable UI effects**, and turn off **Show the Start Page on startup**.
It also disables **Check for updates for installed addons** in Construct
releases that support that setting (r422 and later). Other saved Construct
settings are preserved, and the selected Chromium profile stays unchanged.

## Export targets

The **Construct** engine has one target per build Construct's export types produce. Every target runs the same export task with the export type it belongs to, so they share the source settings, the browser profile and the Construct account.

| Target                   | Construct export   | Output                                |
| ------------------------ | ------------------ | ------------------------------------- |
| `web`                    | Web (HTML5)        | Web directory                         |
| `webview2-windows-x64`   | Windows (WebView2) | The `x64` folder of the export        |
| `webview2-windows-arm64` | Windows (WebView2) | The `arm64` folder of the export      |
| `webview2-windows-ia32`  | Windows (WebView2) | The `x86` folder of the export        |
| `wkwebview-macos-arm64`  | macOS (WKWebView)  | Folder with a universal `.app` bundle |
| `cef-linux-x64`          | Linux (CEF)        | The `x64` folder of the export        |
| `cef-linux-arm64`        | Linux (CEF)        | The `arm64` folder of the export      |
| `cef-linux-arm`          | Linux (CEF)        | The `arm` folder of the export        |

Construct's Windows and Linux exports hold one self-contained folder per architecture next to each other. Each architecture is its own target and publishes only its folder, so a Steam depot or itch.io upload carries one architecture. Target ids name architectures the way Node does, so the `x86` folder is `ia32`. All targets of one export type come from a single editor export: enabling `cef-linux-x64` and `cef-linux-arm64` together runs Construct's export once and extracts two folders. A target whose folder the export does not contain fails with a missing folder error; older Construct releases, for example, do not export `arm64`. A WebView2 folder holds the game's `.exe`, a `package.json` and the project files; the Steam launch option points at that `.exe`. The macOS export is a single universal `.app` bundle next to Construct's signing and notarization helper scripts, and Pipelab publishes the whole export. The `arm64` in the macOS target id names the architecture Pipelab uses to pick a default for your machine.

Pipelab drives Construct's editor in a browser, so every target can be built on any host operating system. Construct decides which exports an account can use: the desktop exports need a Construct plan that includes them, and a target the account cannot use fails with an export type unavailable error.

When a destination needs a desktop build, Pipelab adds the desktop export that matches the operating system and architecture it runs on. Steam and itch.io accept the desktop outputs; Poki accepts web builds only. Pick any other target of the Construct build in a deployment's output list to publish another platform. Targets are exported one after another because they share the browser profile.

Steam features such as achievements are provided by Construct and its Steamworks plugin, not by Pipelab. Pipelab uploads the exported folder.

A workflow can combine builds, for example a Construct web build for Poki next to a Construct desktop build for Steam. The web build is a normal build you can edit or remove later.

While Construct exports, the run page shows the step the export is at: starting the browser, opening the project, choosing the export options, preparing the export, and downloading it. Opening the project shows its loading percentage as a progress bar; the log keeps one line per 10%.

## Requirements and failures

Pipelab loads its browser automation tools only when a Construct operation
needs them. Starting the app or listing available profiles does not download
Playwright or Chromium. The first browser profile inspection or export may
download the pinned Playwright runtime; an export also downloads Chromium if
it is missing. Downloads are cached in Pipelab's local data directory and
reused on later runs. Internet access is required for a first download.
Profile checks open the profile in the same Chromium the export uses, whichever
browser the profile came from, and download it first when it is missing.

The browser profile is required because it holds the plugins (addons) installed in
your Construct editor; Chrome, Edge, Brave, Opera, Vivaldi and other
Chromium-based browsers are listed, in every profile they have. Firefox and
Safari profiles cannot be used, because the export runs on Chromium. The
**Construct account** is only needed to be sure the session is always signed in:
without it Pipelab is in the same state as the profile you picked, so that
profile has to stay signed in to Construct.

Two buttons sit next to **Browser profile**. **Test** shows what Pipelab sees in the
chosen profile, as chips under a one-line verdict: the **Session** (signed in or visitor),
the **Account** (the name of the Construct account the profile is signed in to, to tell
several profiles apart), the **Edition** (the licence Construct gave the session), the number of **Addons**
(hover the chip to read their names), the **Browser** and the Construct version when one
is set. It opens a throwaway copy of the profile, as a run does, so it takes a few
seconds, and it changes nothing. With a Construct account selected, the chips say the account signs in, and
still list the addons. A profile that is not signed in is reported as a warning:
Construct accepts it as a visitor on the free edition, which is enough for some projects,
and the run goes on. **Reconnect** opens the profile's own browser on the Construct editor
so you can sign in; close the browser, then press **Test** again. A profile that is
not in a known browser's folder is opened in the Chromium Pipelab exports with.

Source settings reuse the browser profile list for the current agent. Use
**Refresh** in Source settings after adding or removing a local profile. Pipelab
checks the selected profile directory when it validates the source.

Choose a compatible local Chromium profile that can access the Construct editor and project. Pipelab refreshes its managed profile from the selected profile before each run, while keeping the managed browser and Construct cache in place. This picks up current login state and installed Construct addons without requiring a profile reset. With no Construct Account Connection, the managed profile is scoped to the Pipelab project and selected browser profile and uses that profile's saved login. With a Connection, the profile is also scoped to the account username; Pipelab keeps a separate account session and does not import the selected profile's Construct login data. Changing Construct versions reuses that account-scoped profile while keeping stable and beta account sessions separate. Pipelab does not modify the selected browser profile. Same-profile exports run one at a time.

The managed profile remains in Pipelab's local cache between runs and can
include site data from the selected Chromium profile beyond Construct. Pipelab
does not automatically expire or remove this managed copy. On POSIX systems,
its managed profile directories are restricted to the current user.

**Construct version** is not shown in the creation wizard; set it in
Configuration after creating the workflow. When it is blank, Pipelab reads `savedWithRelease` from
`project.c3proj` inside the selected `.c3p` file and opens that Construct
release. If the project has no saved release metadata, Pipelab uses the current
editor. Anything you enter is appended as-is to `editor.construct.net/`, with no
interpretation, so `r397`, the patch release `r432-2`, `latest` or `beta` all work
as typed. The field offers the project's saved release (for example `r466-2`),
`latest` and `beta` as one-click suggestions; clicking a selected suggestion again
clears the field. Saved patch releases are preserved when the version is empty.

If required profile data cannot be refreshed, Pipelab stops the export rather
than using an older copy. Cancelling a queued export or an export refreshing
its profile stops it before browser launch.

If the selected browser profile is signed out of Construct, Construct does not refuse
it: it treats it as a visitor on the free edition, and the export goes on as that
visitor. If the project exceeds the free edition limits, Pipelab says so. To use your
account, open the profile in its browser, sign in to Construct, then close the
browser, or use **Reconnect**. Pipelab does not modify the selected browser profile.

Desktop remembers the local Construct Connection selected for the workflow
alias. CLI runs do not need a saved Connection registry; provide the alias's
username and password from the environment that starts the run. When a
Construct Account Connection is selected, Pipelab keeps its session in a
username-scoped managed profile without importing the selected browser
profile's Construct login data. It authenticates through Construct's account
service on first use or when the cached session is rejected, then reuses a
confirmed session for that account. Leave the account alias empty to use the
selected profile's saved session.

For CLI runs, set the credentials in the process environment and pass
only environment variable names to `--connection`.

```sh
pipelab workflow run <workflow-id> \
  --connection construct-production.username=env:CONSTRUCT_USERNAME \
  --connection construct-production.password=env:CONSTRUCT_PASSWORD
```

Replace `construct-production` with the alias saved in the workflow. Pipelab
checks that both required fields are present before starting export. Connection
values are redacted from run logs, errors, and saved results. Literal CLI
values are accepted, but may appear in shell history and process listings.
If Construct reports that the project exceeds Free edition limits, Pipelab
shows a plan-specific error after account authentication and project loading.

Existing custom profile directories outside the usual browser locations remain selectable when they contain a Chromium `Preferences` file. Profile selection reads browser metadata without launching a browser or scanning profile storage. Project loading and download preparation have bounded waits (120 seconds by default). If the download is not ready in time, the run error includes Construct's visible status and a screenshot path when it can capture one. Browser launch, sign-in, timeout, export, and archive extraction failures appear in the run logs. The provider does not declare a host-platform allowlist, so exact OS coverage is not guaranteed here.

Pipelab's currently registered Construct integration does not provide the
in-editor addon or Discord/Steam Rich Presence actions described by older
guides.
