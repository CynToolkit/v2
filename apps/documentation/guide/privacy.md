# Privacy and usage reports

Pipelab can send anonymous usage and crash reports to help us fix problems. They are **off until you
say yes**: the first time you open the desktop app it asks, and **Settings → General → Usage and
crash reports** changes your answer at any time. Turning it off takes effect immediately.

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

The command line only reports when you have allowed it in Desktop's settings on the same machine,
or when `PIPELAB_TELEMETRY=1` is set (for example in CI).

Desktop and server crash reports read your choice each time, so changing it applies at once. A
build that has no PostHog key (a local build) never sends anything.
