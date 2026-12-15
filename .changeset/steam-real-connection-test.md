---
"@pipelab/providers": patch
"@pipelab/core-node": patch
"@pipelab/shared": patch
"@pipelab/cli": patch
"@pipelab/ui": patch
---

Every run now starts with a "Preflight checks" step, in the run view and the CLI, with each check as a sub-step. It tests every connection the run uses once, with the provider's connection test (the Connections page's Test button), then the destinations, and every other step waits for it. A Steam connection is tested with a real SteamCMD login and fails when Steam rejects the saved session. The Steam preflight no longer checks the App ID or Depot IDs, and Poki's connection test now fails on a missing login like a run does. Testing a connection installs what it needs first (SteamCMD) outside the test's timeout, and the Test button shows the progress with its details in a tooltip.

A verified connection test now says what it confirmed, such as the account it signed in as, in the Connections dialog and list and in the run's preflight log.

The Connections list remembers each connection's last verified or failed result across reloads. The state belongs to the exact values tested (stored only as a hash), never expires, and is replaced by the next Test or run preflight of the same values, from the app or the CLI.

The workflow list shows each workflow's route as overlapping provider icons (source, then destinations, with a count when a provider is used more than once). Hovering an icon shows its name.

A Poki destination now requires a Poki account Connection, like Steam and itch.io, and shows an error until one is chosen. The run and the preflight use that account's saved login, so the standard Poki CLI login is no longer used without a Connection; each Poki connection has its own login file, keyed by an id generated when the connection is created, and the Test button signs in through the browser when no login is saved, so no terminal is needed (a run's preflight never does). The workflow list also shows each workflow's enabled notification channels after its destinations.

Adding a connection from a workflow's builds, destinations or notifications now opens the same dialog as the Connections page, with the same Test connection button, and saves only after a test that did not fail.

A workflow has a Triggers section above its source. Manual is always available; you can add any of: a cron schedule (several allowed), When the source changes (after a quiet time) or When the source declares a new version. A build starts when any of them fires. Automatic builds run on the machine that hosts Pipelab while it runs, with the version the source declares and the Connections saved for the workflow, and never overlap.

Dates and times in the editor now follow the interface language (French gives 24-hour times, English gives AM/PM), and a new Time format setting lets you force 24-hour or 12-hour. This covers runs, artifacts, workflows, settings, cloud files, the file picker, the account page and the trigger preview.

The interface language is now Automatic by default and follows the browser or system language (English when it is not translated); choosing a language in Settings still fixes it. The CLI setup wizard offers the same choice.

Destination, source, build and notification status indicators now follow a real status instead of comparing translated text, so the orange "needs attention" dot shows in every language, not only English.

A destination whose connection is not chosen on this machine now says "A Steam account connection is required." (same wording as an empty field) instead of the generic "Choose a connection to continue.", and the edit buttons and notification toggle tooltips use consistent wording.

A connection alias shared by several destinations (two Steam apps on one account) is now flagged on every destination that uses it, not only the first.

The "matching saved connection / Use this connection" banner under a connection field is gone: the dropdown already lists the account, so it only repeated it.

A new **Project settings** page in the sidebar, with an **Integrations** tab, lets each project choose, once, a connection for the providers that need one only while you edit. The first is **Steam Publisher**, a new connection type holding a Steamworks publisher Web API key. With it, the Steam destination's **Steam app** and **Depot** fields become lists fed by Steam (all apps of the key's group, then the chosen app's depots) instead of free text, with Test reporting whether Steam accepted the key. Without the connection, or when Steam is unreachable, the fields stay inert with a link to Project settings or a Retry button, and Project settings shows an orange dot while a workflow needs it. The key stays encrypted with the other connection secrets, is only sent by the Pipelab backend to `partner.steam-api.com` in a header, is never used by runs, the CLI or SteamCMD, and the choice is stored with the project on this machine, never in workflow files. Uploads still go through SteamCMD.
