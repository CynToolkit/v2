---
"@pipelab/providers": patch
---

The Construct preflight now fails the run when it cannot confirm that the selected browser profile is signed in to Construct, instead of letting the export fail later. A profile that Construct treats as a visitor on the free edition ("Not logged in") is no longer taken for a signed-in one: the check warns and the run goes on. The check opens the profile in the same Chromium the export uses, whichever browser it came from, and waits as long as the export does. More Chromium-based browsers are listed (Opera, Opera GX, Vivaldi, Chrome Beta and Canary, Flatpak and Snap installs), and the Construct source explains that the profile is required for plugins and the account is optional.
