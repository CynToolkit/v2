# @pipelab/constants

## 1.0.0-beta.36

### Minor Changes

- [#140](https://github.com/CynToolkit/v2/pull/140) [`70d47bb`](https://github.com/CynToolkit/v2/commit/70d47bb42d4ad8dbbc30290f1ccaab59bad9115f) Thanks [@Armaldio](https://github.com/Armaldio)! - An editor served from another origin, such as the hosted editor, can now run your workflows on an agent you approve once, whether the agent is on your computer or on a remote machine. Run `pipelab serve` (behind an HTTPS reverse proxy or tunnel when remote), select **Connect an agent** in the editor's "agent not connected" notice, enter the agent's `http://` or `https://` address and compare the verification code with the one the agent shows. Approve it with `y` in the agent's terminal or `pipelab pair approve`. The browser then reconnects by itself, proving a key it cannot export with a fresh signature each time, so no secret ever crosses the network. `pipelab pair` lists, declines and revokes editors; revoking ends an open connection. `--allowed-origin` names another editor origin and can be repeated. Nothing connects until you ask, and the dialog is translated in every language.

## 1.0.0-beta.35

Initial prerelease of the new Pipelab v2 product.
