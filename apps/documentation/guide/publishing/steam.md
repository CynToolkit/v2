# Publish to Steam

Steam is a Release workflow destination for desktop application directories targeting Windows, Linux, or macOS. The upload runner currently supports an **x64 Linux host**; run the workflow there. The accepted artifact target list does not mean uploads can run from every OS.

## Configure the destination

1. Add a Steam account connection in Pipelab with the Steam account name. Pipelab uses it to select the matching SteamCMD login cache. **Test** on the connection performs a real, non-interactive SteamCMD login with the saved session and fails when Steam rejects it, such as after the session expired or was revoked. It never asks for a password. When SteamCMD is not installed yet, **Test** installs it first: the button shows the progress, with the details in its tooltip, and the installation does not count toward the test's timeout. A run does this same check once, in its **Preflight checks** step, before anything is built. Pipelab does not check access to the App ID or Depot ID: a wrong one fails at upload with Steam's own message.
2. Add **Steam** as a destination and select that connection.
3. Choose the **Steam app** from the list. The list comes from a [Steam Publisher connection](#choose-games-and-depots-from-steam) chosen once for the project.
4. For each enabled deployment slot, choose its required **Depot** (the depots of the chosen app).
5. Connect the compatible desktop application artifact and run the Release workflow. The build description comes from the **Description** you enter when you ship (the version when it is empty).

The workflow uploads through SteamCMD. Pipelab ensures the upload tool is available and tries the selected account's saved SteamCMD login without passing a password. SteamCMD keeps its login cache in its `config/config.vdf`; Pipelab preserves the SteamCMD directory between runs. Invalid or empty App ID/Depot ID values fail validation, and host checks reject unsupported upload hosts. The upload action returns delivery metadata to the workflow; do not expect a user-facing task output variable.

## Choose games and depots from Steam

The **Steam app** and **Depot** fields are lists fed by Steam, so you pick instead of typing and cannot make a typo. They need a **Steam Publisher** connection, which holds a publisher Web API key. You set it up once per project:

1. Open **Project settings** in the sidebar (they belong to the current project, unlike the app's **Settings**), on the **Integrations** tab. The **Steam** row asks for a connection; the entry and the tab show an orange dot while a workflow of the project has a Steam destination and none is chosen.
2. Choose **New connection** and paste the key. Create the key in Steamworks under **Users & Permissions** > [**Manage Groups**](https://partner.steamgames.com/pub/groups/) (the **Get these credentials** link in the tab goes there; Valve's [key documentation](https://partner.steamgames.com/doc/webapi_overview/auth) describes the steps): in a group that contains your apps (Valve recommends a dedicated group), use **Create WebAPI Key**. This needs an administrator of your Steamworks account.
3. **Test** reports whether Steam accepted the key and how many apps it sees.

The choice belongs to the project on this machine, not to the workflow files, so sharing or exporting a workflow never carries it. Every app of the key's group is listed with its type (game, demo, tool…); the depots appear once an app is chosen. Without a connection, or while Steam is unreachable or rejects the key, both fields are inert with the reason and a link to **Project settings** (or a **Retry** button); a saved value stays and is flagged when Steam does not list it. A field can still be bound to an environment variable with its binding toggle.

The key is only needed to configure a destination, not to run it. Runs and the CLI use the App ID and Depot ID saved in the workflow and never see the key, so a CLI-only host works with the IDs saved from the editor (the CLI has no discovery command). Valve requires publisher keys to stay on a secure server and never ship in a game, so Pipelab:

- keeps the key in the connection's encrypted storage, like any other connection secret, and never writes it to a workflow, a run log or a build;
- uses it only from the Pipelab backend, over HTTPS to `partner.steam-api.com`, with the key in a request header rather than the URL, and never in the browser page, a game build, or SteamCMD;
- reads from Steam only (app list and depots); uploads still go through SteamCMD with your saved login.

If you restrict the key to IP addresses in Steamworks, add the address of the machine running Pipelab. If the key leaks, revoke it in Steamworks and replace it in the connection.

An upload does not set a build live on a branch; do that in Steamworks.

## Authenticate SteamCMD

Deployments that use the same SteamCMD install upload one after the other, even when the workflow runs them together: SteamCMD keeps its login in one folder, and two uploads at once clash. A deployment waiting for its turn says so on the run page, and the one uploading shows a progress bar with its percentage; its log keeps one line per 10% instead of every redraw of SteamCMD's bar. SteamCMD uploads in several passes and counts from 0% again on each one, and Steam does not say how many there are. The ring fills during the first pass; from the second one it goes back to spinning and the line under the title says `(pass 2, 40%)`, so the progress never goes backwards. Each upload writes its build scripts to its own folder in the run. When Steam answers **Access Denied**, the run says so: in Steamworks, the account needs the permissions to edit the app and publish its changes, and the depot must belong to the app. When Steam answers **Invalid Parameter**, the depot is not one of that app's depots, or the App ID is wrong.

The first workflow run requires SteamCMD to have a cached login for the selected account. If the cache is missing, expired, or rejected, the run log shows a complete command using the absolute SteamCMD path managed by Pipelab. Run that command in a terminal. SteamCMD will prompt there for any required password or Steam Guard verification, save its login cache, and then you can retry the workflow.

The manual command uses the same SteamCMD installation and cache as the workflow. It contains the selected account name, but never the account password. SteamCMD may ask you to authenticate again if its cache is revoked or expires. See Valve's [SteamPipe CI/CD guidance](https://partner.steamgames.com/doc/sdk/uploading) for details about preserving SteamCMD's `config/config.vdf` between runs.

## Minimal destination values

```text
account: <connected Steam account>
appId: <Steam App ID>
slot.depotId: <Depot ID for this slot>
```

Use the App ID and Depot IDs of the matching Steamworks application and depot. A connected account and a valid Steamworks configuration are prerequisites; Pipelab does not create the app or depot. This integration page covers build delivery only; older Construct and in-game Rich Presence instructions are not part of the current Steam provider.
