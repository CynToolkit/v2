# Publish to Poki

Poki is a Release workflow destination for a web application directory, such as a Godot web export. Each upload needs a Game ID and version metadata. Pipelab uses the authentication cache created by Poki's browser sign-in flow.

## Configure the destination

1. Add **Poki** as a destination, choose its **Poki account** Connection (see [Poki accounts](#poki-accounts)) and choose the **Poki project** (its Game ID).
2. Connect a web application directory artifact and run the Release workflow.

The Poki account and project are required and checked before execution. The version name and release notes come from the **Version** and **Description** you enter when you ship (the notes fall back to the version when the description is empty). The action stages the artifact in a temporary directory, writes the Poki CLI configuration, and runs the pinned `@poki/cli` upload command. Sign in from the Poki Account Connection: press **Test** (or **Connect & Save**) and a sign-in window shows Poki's sign-in link with **Copy** and **Open** buttons, and opens it for you. Pipelab exchanges the returned sign-in code and saves the login for that Connection. When the browser is on the same computer as Pipelab, it continues by itself. When it is on another device, or you use Pipelab from a server, sign in there, copy the address the browser ends on (it starts with `http://localhost:`) and paste it into the window. No terminal is needed.

### Poki accounts

Every Poki destination uses a **Poki Account** Connection, so the destination shows an error until one is chosen. Create one and name it as you like, such as `studio`; to publish to more than one Poki account, create one per account. It stores no token. Each Connection has its own saved login, kept in Pipelab's managed directory (`poki-accounts/<id>` under its third-party directory), where `<id>` is a random id Pipelab generates when the Connection is created and never changes, so renaming a Connection keeps its login and two Connections never share one. Pressing **Test** on a Connection with no saved login opens Poki's sign-in in your browser and saves the login; a run's preflight never opens a browser. A login made by the official Poki CLI in your user config directory is not used for a Connection. If the Connection has no saved login, the step stops before uploading and tells you to press **Test** on it. For a terminal or a server, `pipelab settings integrations poki login <id>` signs in the same way: it prints the link, so you can open it on another device and paste the final URL into the waiting command. The command only signs in; it does not upload a build. Poki authentication is account-wide, so this command does not need a Game ID. If a workflow has no cached login, it stops before uploading and prints the sign-in command. CLI, network, authentication, and upload errors appear in step logs. The action declares no output variables; the Release workflow records delivery metadata.

The official Poki CLI supports these upload commands:

```sh
npx @poki/cli init --game <game-id> --build-dir dist
npx @poki/cli upload --name "<version>" --notes "<release notes>"
```

Poki's access tokens last two minutes, so before each upload Pipelab renews the saved one and writes it back to the Connection's login, as the Poki CLI does. If Poki refuses the renewal, the step stops and asks you to sign in again with **Test**. A reset connection during the upload is reported as such, not as a login problem.

Pipelab's sign-in command completes the browser authentication before any workflow upload. Once the CLI has cached the login, workflow uploads can run without opening a browser while the cached session remains valid.

## Minimal destination values

```text
project: <Poki Game ID>
```

At Ship time: Version `1.0.0`, Description `Initial web build`.

Create and configure the game in the Poki Developer Portal first. The game ID must correspond to that project.

Once the Poki Account Connection is signed in and chosen on the destination, **Poki project** becomes a searchable list of the games the account can open, shown by title, and picking one fills in its game ID. Poki lists the games of the account's first team; the `$` button binds the field to an environment variable, which is how to use a game from another team. While the account is not chosen, not signed in, or Poki cannot be reached, the field says why and offers Retry.
