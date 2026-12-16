# Build and ship with a Release workflow

A Release workflow prepares an artifact and routes it to one or more
destinations.

## Configure a workflow

1. From the dashboard, choose **New workflow** in a project.
2. In **Name & description**, enter the workflow name and description.
3. In **Source & project path**, choose a source and provide its required
   project file or folder. Source-specific file rules apply, such as `.c3p` for
   Construct projects or `.zip` for ZIP sources.
4. In **Destinations**, choose one or more places to publish the release.
5. Check **Review** for the workflow name, description, source and path, and
   destinations, then choose **Create workflow**. Pipelab applies any existing
   build and output defaults that can be resolved. It opens the workflow's
   **Configuration** section after creation.

If setup still needs information, an **Action required** card explains the
current blocker and offers one relevant action. Use its previous and next
controls to move between blockers. The action opens the source, destination,
or build editor in Configuration, or takes you to Connections. For a missing
provider account, **Add** opens a new connection form; **Select** opens the
existing destination field so you can choose a saved account. Unresolved
defaults remain visible there for you to complete.

A workflow needs at least one enabled destination to ship. If you remove or
disable every destination, or the only remaining ones are unavailable on this
computer (such as Pipelab Cloud without a configured Cloud Worker), the
workflow shows a blocker and **Ship** stays unavailable. `pipelab workflow run`
refuses the same workflow with the same message, including with `--dry-run`.
You can still save the workflow and edit its builds.

Provider cards are populated from the providers available in the application.
Compatibility depends on the artifact type, destination, selected target, and
host. The [provider catalog](/guide/integrations/) links to the exact inputs,
credentials, tools, and target limitations for each provider.

### Renaming a workflow

On the Workflows page, open a workflow's **⋯** menu and choose **Rename workflow**.
Only the name changes; its configuration, run history and artifacts stay as they are.

### Connections and values

Connection fields use workflow aliases such as `itch-studio` or
`steam-production`. Pipelab names the alias for you when you pick an account;
it appears under the account field, where the pencil icon renames it. The
workflow stores the alias; Desktop remembers which
saved Connection fulfills it for that workflow. The same alias can resolve to
a different saved Connection in another workflow. Changing a saved Connection's
display name does not change the workflow alias. Renaming an alias updates its
workflow references and shows a reminder to update any CLI or CI mappings that
use the old name.

A destination is labelled with its provider name, such as **Steam**. When a
workflow has two destinations for the same provider they are numbered (**Steam
1**, **Steam 2**); give each a destination name such as **Studio** or
**Personal** to tell them apart. The editor shows that name beside the provider
(for example, **Itch.io — Studio**) and keeps it separate from the Connection
alias. Before shipping, Pipelab previews the selected saved
account for each destination and warns if multiple destinations use the same
Connection; using one account more than once is allowed when that is intended.

The creation wizard stays focused on the essentials and does not show these
advanced controls; set up accounts, aliases, and value sources in
Configuration after creating the workflow.

Ordinary provider properties are literal values by default. To save an
environment binding instead, turn on **Use environment variable** beside the
field's label in Configuration and enter the variable name. Pipelab reads that variable from the environment of
the client that starts the run and checks required bindings before starting any
workflow steps. In the Desktop app, the variables forwarded to the run are the ones
the run itself resolves, including a binding embedded in a longer value (text before or after the
binding) and bindings of builds Pipelab wires automatically.
Connection fields are managed through aliases and do not use
this ordinary-property control.

### Run a portable workflow from CLI or CI

A portable Release Workflow JSON file can run without a saved workflow index or a local Connection registry. Keep the workflow file and its referenced source files available in the runner workspace; relative provider file and directory settings resolve from the workflow file's folder.

Pass provider Connection fields for the current run with repeatable `--connection alias.field=VALUE` options. Use `env:NAME` for secrets from the CLI process environment.

```sh
pipelab workflow run ./release.json \
  --connection itch-production.apiKey=env:WORK_ITCH_KEY
```

For GitHub Actions, map a repository secret into the runner environment and reference it in the command. This assumes Pipelab CLI is installed on the runner:

```yaml
steps:
  - uses: actions/checkout@v4
  - name: Publish release
    env:
      WORK_ITCH_KEY: ${{ secrets.WORK_ITCH_KEY }}
    run: >-
      pipelab workflow run ./release.json
      --connection itch-production.apiKey=env:WORK_ITCH_KEY
```

Unprefixed values are literals. When a provider declares a path-valued Connection field, a non-secret SDK path such as `/opt/steamworks` is passed verbatim; Pipelab validates the alias and field against that provider schema. Literal values can appear in shell history and process listings, so use environment references for secrets. The Steam Connection field is its account username; SteamCMD uses its saved login cache and may require an interactive password or Steam Guard prompt when the cache is absent or rejected. See [Authenticate SteamCMD](/guide/publishing/steam#authenticate-steamcmd) and the [CLI reference](/cli/reference#run-a-release-workflow) for details.

The browser package includes the built-in provider fields and safe defaults, so
an open workflow draft can still show and edit them while the agent is
disconnected. Fields that need host inspection and build targets whose
availability cannot be checked are marked as requiring the agent. Static
required-field hints do not resolve defaults, plan the workflow, or establish
that it is ready to ship; those checks and creating or saving a workflow still
require the agent.

## Workflow sections

The workflow editor has these sections: **Configuration**, **Builds**,
**Plan**, **Runs** (with its **Artifacts** view) and **Settings**, the gear at
the right of the tab bar. The header and tab bar stay in place while you switch
sections, and each section keeps its open rows and scroll position; the tab bar sticks to the top as you scroll. Builds shows how many are
enabled, and a badge next to the title counts planner errors and opens the Plan.
The arrow next to **Ship** offers _Ship without checking destinations_ (the CLI's
`--skip-preflight`, for one run) and _View plan_. When two or more destinations are
enabled, each destination card also has a rocket button, **Ship to this destination
only** (the CLI's `--destination`): that run builds and ships only what the destination
needs, the release dialog lists just that destination, and the saved workflow does not
change. Its readiness ignores the other destinations, so a test build to Pipelab Cloud
can go out while a store destination is still being set up. Configuration is the main view for the source and
destinations. Its settings save automatically as you edit; there is no Save
button. Opening a workflow does not change its saved build or routing choices.
Above the source, **Trigger** says what starts a build. It is **Manual** by
default: you start builds with **Ship**. See [Triggers](#triggers) for the
automatic ones.
Choose **Add destination** to open the provider picker. Provider-specific
settings remain in each destination's edit view. The picker stays available
for providers already in the workflow, so you can add the same provider more
than once. Use separate destinations when publishing to different provider
accounts or projects; use deployment slots under one destination for variants
of the same account or project, such as Windows and Linux channels.

In the browser folder picker, select a folder from the list or navigate into
it and choose **Open Folder** to use the current folder.

**Plan** draws what a run would do as a graph, from the source through builds to each destination slot. It shows the steps Pipelab adds automatically. Review validation issues in **Configuration**. Builds and slots that cannot run on this host are left out. Drag to pan and scroll to zoom; the fit button reframes the whole graph. It never runs anything.

Use **Builds** when you want to customize producers or targets. Adding a build
is an explicit choice: select its type and engine. A build's engine cannot be changed afterwards; add a new build for another engine. A new build is unused until a deployment reads one of its targets. The catalog shows
when a target is unavailable on the current host and why. Configure a build to
edit its settings or remove it; references to its outputs are never rerouted
automatically. Use **Duplicate** on a build to copy it, with its settings, targets and hooks, right below the original under the name "… copy"; deployments that read the original keep reading it. Build settings take effect when you apply them. If you leave
Builds with unapplied edits, Pipelab asks whether to keep editing or discard
those edits. Pending workflow changes save automatically before navigation;
the browser also warns if you reload or close while a save is pending or has
failed, or while Build settings remain unapplied.

A Construct source uses the **Construct** engine for its web and desktop exports, and Poki can take the web build as input. Pipelab adds the build a destination needs for you; see [Construct](./integrations/construct.md#export-targets).

A build **exposes** every target its engine offers on this host as an output, but Pipelab only **builds** the targets something uses: a destination slot, a Bundle input, or another build. An Electron build can expose Windows, Linux and macOS while two Steam slots read only the Windows and Linux outputs; macOS is not built. A build that nothing uses does not run, so a build has no on/off switch of its own. Each target runs separately, so one run builds one operating system. Targets are not switched on or off. Every target an engine offers is always there, with its own settings; a target is **used** when an enabled deployment slot, a Bundle input or another build reads it, and unused otherwise. Pick any target of an existing build in a deployment's output list; you do not need one build per operating system. Pointing a slot elsewhere makes the previous target unused but keeps its settings.

When you create a workflow, Pipelab fills the empty deployment slots once, and the builds it adds always target the operating system Pipelab runs on. It never fills a slot later: a slot you add afterwards, or leave empty, stays empty until you choose an output, and a run or dry-run reports "Choose an output for this destination." until you do. At creation, a Construct or Godot source with an empty Folder or Steam slot gets the engine's own native desktop export for the current OS (WebView2 on Windows, WKWebView on macOS, CEF on Linux for Construct). A source with no desktop export of its own, such as a web app folder, is packaged with Electron. If the engine has no target for the current OS, nothing is added. Slots are not tied to an operating system: choose any output for any slot.

An **Existing build** publishes a desktop build you made yourself, for example a Construct export you ran by hand or a CI artifact. Use a **Folder** source that points at the build, add an Existing build from the Builds tab and enable the target that says what the folder is: Windows, macOS or Linux, with its architecture. Destinations then treat the folder like a build Pipelab made, so Steam accepts it. The folder is published as is, so point the source at the folder that holds the game (for Construct's Windows and Linux exports, the `x64` folder inside the export) and extract a ZIP first. An Existing build is never added automatically.

A **Bundle** build puts the outputs of several other builds into one ZIP. Add it from the Builds tab, then choose its **Inputs**: any build output it can read, such as the Windows, Linux and macOS builds. The ZIP holds one top-level folder per input, named after its build and target. A bundle never picks its inputs automatically, cannot include itself, and can itself be an input to another bundle. A bundle offers two outputs. The **ZIP** output is an archive, which the ZIP and itch.io destinations accept. The **Folder** output is the same content left as a folder, and it keeps what every input has in common: a bundle of two macOS builds is still a macOS application, so Steam accepts it, while a bundle of Windows, Linux and macOS builds is not tied to a platform and Steam refuses it. Poki accepts neither.

By default each input goes in a folder named after it. In the bundle's settings, **Folders in the bundle** lets you choose that folder for each input: type a name such as `intel`, or `/` to place the input at the root of the bundle. A bundle made of an Apple Silicon build at the root and an Intel build in `intel/` gives Steam one macOS depot with both, which is how a game ships both Mac builds when Steam offers no way to pick a depot by processor (it filters depots by operating system and by 32 or 64 bit, not by Intel or Apple Silicon). Two inputs cannot share a folder, and a folder cannot leave the bundle (no `..`, no drive letter). A bundle with an input this host cannot build, such as a macOS build on a Linux machine, is not built there, and the deployments that read it are skipped. The Plan still draws it, faded, with the deployments that read it, and the Builds tab marks it Unavailable instead of Not used. Bundle builds are never added automatically and do not support Before build hooks.

The workflow plan supplies compatible inputs and provider options for **Build settings**. Opening settings uses the current plan. Changes to workflow settings refresh the plan.

### Release hooks

Hooks are ordered shell commands you can add, enable, disable, reorder, and
remove. The same saved hooks run from the editor and CLI.

| Hook                                | Where to configure it                                                                 | What it runs on                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Before build**                    | Electron **Build settings**                                                           | Once on the profile’s staged input before Electron packages its targets.                                                                                                                            |
| **After build** or **After export** | **Build settings** on a profile that produces a local artifact                        | Once per target, on a copy of the packaged or exported output. Downstream builds and deployment slots get the modified files. Exporter profiles use the **After export** label for this same stage. |
| **Before deployment**               | Defaults in **Edit destination** and overrides in each slot’s **Deployment settings** | On that slot’s private copy, before the destination reads it.                                                                                                                                       |
| **After deployment**                | The destination’s settings                                                            | Once all its active slots publish successfully. Runs from the run workspace and can use the destination ID to report success.                                                                       |

Set **Default before-deployment hooks** in **Edit destination** to share the
same preparation commands across slots. In **Deployment settings**, choose
**Use destination defaults**, **Use slot hooks**, or **Skip hooks**. Slots with
their own hooks already configured keep using them. Changing the mode preserves
the slot’s commands so you can switch back later.

In workflow JSON, set the destination’s `beforeDeploy` array for its defaults.
A slot’s `beforeDeployMode` accepts `inherit`, `custom`, or `skip`. If omitted,
the slot uses its own `beforeDeploy` array when present and inherits otherwise.

Each hook takes one shell command. Managed Node.js and pnpm are available on
`PATH`. For a directory artifact, the command runs inside the directory. For
a file or archive, it runs in the containing directory. Edit the artifact in
place and keep its filename and container type. The first hook of a chain works on a copy of the artifact, kept in the run's own staging folder, so the original build is untouched and the copy is removed with the run. For example, an Electron
before-build hook can run `node ./setSDKEnabled.js 0` from the staged input,
where a script beside `data.json` can use `__dirname`.

All hooks receive `PIPELAB_RUN_ID`, `PIPELAB_WORKFLOW_ID`, `PIPELAB_PROJECT_ID`,
`PIPELAB_RELEASE_VERSION`, and `PIPELAB_HOOK_STAGE`. Artifact hooks also receive
`PIPELAB_ARTIFACT_PATH` and `PIPELAB_ARTIFACT_DIR`. Build hooks receive
`PIPELAB_BUILD_PROFILE_ID`, and after-build and after-export hooks also receive
`PIPELAB_BUILD_TARGET_ID`. Deployment hooks receive `PIPELAB_DESTINATION_ID`,
and before-deployment hooks also receive `PIPELAB_DEPLOYMENT_SLOT_ID`.

Each hook section is closed while it holds no hook, and shows how many it has; open it with its title or **Add hook**. Under the commands, **Variables available to the command** lists the variables the stage receives as chips. Hover a chip to read what the variable holds, and select it to copy its name. A chip shows its value
when the editor knows it (the stage, the build, destination or deployment ID);
the others, which only exist while the run goes, show a placeholder such as
`<run id>`.

A preparation hook that exits with an error blocks its consumers. The
workflow’s **Stop on first failure** setting determines whether independent
work can continue. Successful uploads remain published. An after-deployment
hook error is recorded as a warning on the completed deployment. To try a
corrected command, start a fresh run.

By default, each slot publishes when its output is ready. To hold all uploads
until all after-build and before-deployment hooks pass, enable
**Hold uploads until build and deployment preparation hooks pass** in the
workflow’s **Settings** tab. For CLI workflow JSON, this is
`settings.holdUploadsForHooks`. Use `pipelab workflow run <workflow-id> --dry-run --json` to see the
compiled hook steps and dependencies without running commands.

For outputs managed by hooks, **Artifacts** shows the slot copies that
published successfully. If no slot publishes a build’s output, you can inspect
the completed build output there.

Use **Artifacts** to find outputs across runs of this workflow. Artifact
metadata is shown only when the run provides it. Local artifacts can be opened
and cloud artifacts downloaded when those actions are available. Each artifact
links back to its originating run. The **Runs** section remains available for
run status, logs, and delivery details.

## Triggers

A workflow can start its own builds. Open **Configuration**, then **Triggers**,
and choose **Add trigger**. **Manual** is always there: you can start a build
yourself with **Ship** or from the CLI, whatever triggers are set.

Triggers are alternatives (_or_): a build starts as soon as **any** of them
fires. You can add several, for example a nightly schedule and a build whenever
the version changes. A workflow can have any number of schedules, and one
_When the source changes_ and one _When the source declares a new version_
trigger. Combining triggers with _and_ (for example, a schedule that builds only
if the version changed) is not possible; use the new-version trigger for that.

Pick one of the kinds below:

- **On a schedule**: a five-field cron expression (`minute hour day-of-month
  month day-of-week`), read in the time zone of the machine that runs Pipelab.
  `0 3 * * *` is every day at 3:00, `0 9 * * 1` every Monday at 9:00 and
  `*/15 * * * *` every 15 minutes. Lists (`1,15`), ranges (`1-5`), steps (`*/10`),
  `@hourly`, `@daily`, `@weekly` and `@monthly` work too. Builds must be at least
  5 minutes apart. The dialog shows the next three times as you type, and has
  presets for the usual ones.
- **When the source changes**: a build starts once the source file or folder has
  stopped changing for the chosen number of seconds (30 by default). That wait
  is a debounce: every new change restarts it, so a build never starts in the
  middle of a save. Changes in `.git` and `node_modules` are ignored, and so are
  changes made while a build of the same workflow is running, because a build
  writes files too.
- **When the source declares a new version**: Pipelab watches the source like
  _When the source changes_ does, waits 30 seconds after the last change, then
  reads the version the source declares and builds only when it differs from the
  version of the workflow's last build. It also reads the version when Pipelab
  starts, which catches a bump made while it was closed, and once an hour, for
  sources that cannot be watched (network drives). A workflow that never built
  takes the version it finds as its starting point and builds on the next one,
  so turning this on does not release what is already there. A version whose
  build failed is not tried again by itself: fix the problem and choose
  **Ship**.

Automatic builds run on the machine that hosts Pipelab (the desktop app, or
`pipelab serve`) and only while it is running. A build that was due while
Pipelab was closed is not run later, and a schedule starts counting again each
time Pipelab starts. A workflow never runs two builds at once: a trigger that
fires while its build is still running is skipped.

With nobody at the editor, an automatic build takes its **version from the
source** (so _Prefill the version from the source_ in the workflow settings must
stay on), and uses the **Connections saved for the workflow**, the ones you
chose in its destinations. A build that cannot start, for example because the
source declares no version or a Connection is missing, is not recorded in the
runs; the reason is written to the Pipelab log with the `[triggers]` prefix.

Automatic builds ship to the destinations like any other build, so check the
destinations before turning one on. Triggers started by an outside request, such
as a webhook, are not available yet.

## Sources, builds, and destinations

- A **source** provides the project or files that enter the workflow.
- A **build** chooses a producer and one or more build targets. Pipelab can
  recommend and validate a build during workflow creation. Later changes are
  made explicitly in the Builds section. A producer may inspect the project
  and report missing prerequisites before running.
- A **destination** receives a source or build artifact. Each **deployment
  slot** chooses the artifact it will receive and stores provider-specific
  settings.

The planner checks provider compatibility and can insert a provider-declared
transform, such as extracting an archive when a producer requires a folder. A
workflow can use one build output in more than one destination. Provider
requirements are documented on their own pages, for example
[Pipelab Cloud](/guide/cloud-artifacts), [Steam](/guide/publishing/steam),
[itch.io](/guide/publishing/itch), and [Poki](/guide/publishing/poki).

## Inspect a workflow without running it

The CLI can plan and compile a saved Release workflow without running its
tasks:

```sh
pipelab workflow run release-id --dry-run --output ./release-plan.json
```

Replace `release-id` with a saved workflow ID or a unique workflow name. A
dry-run validates providers and references, then writes the plan if `--output`
is provided. It does not execute deployment tasks. See the
[workflow reference guide](/guide/workflow-references) and
[CLI reference](/cli/reference#run-a-release-workflow).

## Follow the run

Choose **Ship** in the editor, or use **Ship** beside a saved workflow on the
project dashboard, to save the workflow, validate its configuration, and open
the release details confirmation. Enter the release **Version** and
**Description** (release notes) there; destinations that need them use these
values, so there is nothing to retype per destination: Poki uploads them as its
version name and notes, Steam uses the description as the build description,
and Itch.io passes the version to Butler as `--userversion`. The desktop
app remembers the last version you entered. Steam's build description contains the
version followed by the notes; when the description is empty, Poki uses the version
as its notes. From the CLI, pass `--release-version` and `--release-notes`; when run in a terminal without them (and not with `--dry-run`), the CLI asks for both. Dashboard shipping opens the same
preflight as editor shipping while keeping the dashboard in view. Pipelab only
starts the run after you confirm the release details and the planner reports a
valid plan. If a workflow needs attention, the dashboard offers its blockers
and a path to Configuration for repair. If workflow data cannot be loaded,
retry the load or return to the dashboard; a cancelled Ship request does not
resume automatically. After shipping, Pipelab opens the live run detail; use
**Runs** to return to its status, step logs, and delivery results, or
**Artifacts** to discover outputs across runs. The
[Runs and history guide](/guide/runs-and-history) covers the run list,
artifacts, and detail view.

Build targets can be limited by the machine that runs the workflow. The built-in engines currently build every target on any host: Electron builds macOS included (an Electron macOS package is not signed or notarized off a Mac), and Construct drives its editor in a browser. A target the host cannot build, and every deployment that takes its output, is shown as unavailable in the editor (the Plan keeps drawing it, faded) and skipped when the workflow runs, so a workflow saved on another machine still runs here with what this host can build.

Every run starts with a **Preflight checks** step, in the run view and in the CLI. Each check is one of its sub-steps, so you see it run, pass, be skipped or fail. Pipelab first checks every connection the run uses, once each (the same check as **Test** on the Connections page), then what is left of each destination and of the Construct source, without uploading anything. A destination whose connection failed is skipped. Every other step waits for the preflight, so no check ever happens in the middle of a run. If a check is definitive — the Construct account rejects its username and password, the Construct browser profile gives no session, a Poki login is missing, the Itch API key is rejected or the account has no game with the configured project name, Poki denies the login access to the configured game, or SteamCMD cannot log in as the configured Steam account — the run fails at once, nothing is built or uploaded, and the run view names the destination and the cause. A check that cannot get a clear answer (for example you are offline) does not block the run, except for a Construct browser profile: when Pipelab cannot confirm that it has a Construct session at all, the run fails before the export starts. A profile that is signed out is only a warning, because the export goes on as a visitor on the free edition. Construct is checked with the account Connection's credentials, or with the browser profile's session when no account is set. A literal Steam App or Depot ID must be digits, and a literal itch.io channel name cannot contain spaces, `:` or `/`; Pipelab refuses to start a run otherwise. An environment binding is not judged until the run resolves it. itch.io creates a channel the first time you push to it, so a new channel name is fine. Steam is checked with a real SteamCMD login using the saved session, and Pipelab installs SteamCMD first when it is missing. Whether the account can reach the App ID or Depot ID is not checked: a wrong one fails at upload with Steam's own message. Pipelab never prompts or asks for a password during the check, and Poki's saved login file is never rewritten. A Poki destination needs a Poki account Connection, like Steam and itch.io. Poki does not publish the endpoint this check uses; if its answer is not one Pipelab recognizes, the game is reported as not verified and the run continues. A verified check says what it confirmed (for example the account it signed in as); the Connections dialog lists it under **Verified** and the run's preflight log repeats it. The Connections page shows each connection's last verified or failed result and keeps it across restarts, for as long as the connection's values do not change; the next **Test** or the next run's preflight of the same values replaces it. A run with `--skip-persistence` does not update it. Run the CLI with `--skip-preflight` to bypass the checks; the run records that they were skipped. `--dry-run` stays offline and does not run them.

By default a failed step does not stop the others: a destination that already shipped cannot be rolled back, so the remaining independent steps still run, the run finishes with errors, and each step that could not run names the step it was waiting on. Turn on **Stop on first failure** in the workflow's **Settings** tab to stop starting new steps after the first failure. In the run view, destination steps use the same name and icon as their destination in the editor. A failed step is shown in red with its reason. When Pipelab can tell where the problem is, the failure also has a **Fix** button that opens the right place: **Connections**, opened on the account the failing destination uses, for a rejected or expired account, the deployment's settings for a missing or wrong provider setting or an empty output, or **Builds** for a failing build step. A failed preflight check fails the **Preflight checks** step and names the check that failed. Every other step is skipped, so nothing is built or run.

## Workflow settings

The **Settings** tab of a workflow holds options that apply to every run of that workflow. They save automatically.

- **General:**
  - **Stop on first failure** is off by default.
  - **Check destinations before running** is on by default. Turn it off to run without the account checks; the run records that they were skipped.
  - **Keep artifacts of failed runs** is on by default. Turn it off to discard what a failed run's completed steps produced.
  - **Prefill the release version from the project source** is on by default. When the source declares a version (Godot `config/version`, the Construct project Version property), the release details and the CLI prompt start with it; otherwise they use the last version you entered. Turn it off to skip the source.
- **Retention:** rules for this workflow's finished runs. A rule you leave unticked is not applied, and with no rule ticked nothing is deleted. The policy is applied when a run of the workflow finishes, once in the background each time Pipelab starts (so age rules also move for workflows you do not run), and when you press **Apply now** in the preview. Editing the rules deletes nothing by itself.
  - **Run history:** keep only the last N runs, and/or delete runs older than N days. A pruned run loses its data (steps, logs, artifacts and files) but stays in history as a summary (status, version, timing, deliveries) marked **Data deleted**, so the run list and the dashboard never shrink. Runs whose data is already deleted no longer count toward the limit.
  - **Artifact files:** keep the files of only the last N runs, and/or delete files older than N days. The run stays in history without its files, so you can keep a long history and a short artifact window.
  - **Failed runs:** delete failed runs (and runs completed with errors) older than N days, independently of the history rules.
  - **Always keep the latest successful run** (on by default) protects the newest successful run from every rule above. The run that just finished and runs in progress are never pruned. Run counts include the run that just finished.
  - A **Preview** below the rules updates as you edit them, and its **Apply now** button (with a confirmation) applies the saved policy immediately. It lists the runs that would be deleted, the runs that would only lose their files, any run kept by the latest-successful protection, and the space that would be freed, measured against the workflow's current history. After you apply it, the result states how much space was freed.
- **Notifications:** which finished runs are announced, both on by default: when a run succeeds and when it fails. A run that completes with errors counts as a failure and a cancelled run never notifies. Pipelab shows a desktop notification for runs started from the app while it is open (it asks for permission the first time you ship), and sends a message to every [notification target](/guide/integrations/notifications) you add, for runs started from the app or the CLI.

Release workflows are not scheduled by Pipelab's current workflow format. The
workflow runs when you choose **Ship** in the editor or on the dashboard, or
invoke it through the CLI.

In hosted mode, the new-workflow wizard also lets you inspect and edit packaged
source, build, and destination fields in a browser-only draft. File paths and
dynamic provider options are not validated there; connect a Pipelab agent for
inspection, runtime readiness, saving, and execution. If an agent attaches while
the wizard is open, the draft stays in place while native path controls and
live target availability become available. Hosted mode controls startup
connection policy; it does not keep the browser in a permanent offline mode.
