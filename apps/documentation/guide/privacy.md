# Privacy and usage reports

Pipelab can send anonymous usage and crash reports to help us fix problems. They are **off until you
say yes**: the desktop app asks the first time you open it, and the command line asks the first time
you run a command in a terminal. One answer covers both on the same machine. **Settings → General →
Usage and crash reports** in the desktop app changes it at any time, and turning it off takes effect
immediately.

## What is sent when you allow it

| Where                 | What                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Editor                | Page views (route only, no workflow content), the app and component versions, and a few named events. |
| Desktop and server    | A crash report: the error message, its stack, the platform and the app version.                       |
| Command line (opt-in) | The name of the command that ran (`workflow run`, for example). Never arguments or option values.     |

Your home folder is replaced by `~` in crash reports. Pipelab does not record your workflow
contents, connection values, tokens, file names or account details, and it does not link the
reports to your account. Session replay and automatic click capture are disabled.

Reports go to PostHog's European Union region (`eu.i.posthog.com`).

## What is stored on your device

Only while reporting is on, the editor keeps a random anonymous visitor ID in local storage so
repeated visits are not counted as different people. Turning reporting off clears it.

## Switching it off for good

Reporting is off unless you opt in, and these always win over the setting:

- `DO_NOT_TRACK=1` turns every report off.
- `PIPELAB_TELEMETRY=0` turns every report off.

The command line only reports when you have said yes, at its first-launch question or in Desktop,
or when `PIPELAB_TELEMETRY=1` is set (for example in CI). It does not ask in CI, with `--json` or
`--no-prompt`, or without a terminal.

Desktop and server crash reports read your choice each time, so changing it applies at once. A
build that has no PostHog key (a local build) never sends anything.
