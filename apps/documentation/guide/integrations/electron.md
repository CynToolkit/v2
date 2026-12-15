# Electron

The Electron provider provides a Release workflow producer for web directory artifacts.

Electron stays available when you add a build. Pipelab adds it by default for a source with no desktop export of its own, such as a web app folder. Construct and Godot sources default to the engine's own desktop export, but you can still add an Electron build next to it or instead of it.

## Patch executable

Enable **Patch executable** (`patchExecutable: true`) when packaging a Windows app to add the `NvOptimusEnablement` and `AmdPowerXpressRequestHighPerformance` exports that request a high-performance GPU. The option defaults to off and applies to the package actions, including Release workflow builds. It is skipped for Linux and macOS targets; installer creation and preview do not apply it.

Pipelab downloads [gpupatch v0.2.1](https://github.com/CynToolkit/gpupatch/releases/tag/v0.2.1) on first use and caches it in the host's third-party tools directory. Supported patching hosts are Windows x64, Linux x64, and macOS x64 or arm64. This does not expand Electron's build support. A failed download or patch stops packaging before the build is published.

For a package action that accepts a JSON configuration, use:

```json
{ "name": "My Game", "patchExecutable": true }
```

For **Package app with configuration**, enable the checkbox directly. For a Release workflow, set `patchExecutable: true` in the Electron producer or Windows target configuration.

## Release workflow producer

The Electron producer accepts a web application directory and declares Windows x64 and ARM64, Linux x64 and ARM64, and macOS x64 (Intel) and ARM64 desktop targets. Every target can be packaged from any host. A macOS bundle is packaged unsigned: signing and notarization require a macOS machine and are not done by Pipelab. An Apple Silicon (ARM64) app has to be signed before it runs, at least ad hoc: on a macOS machine, run `codesign --sign - --force --deep <App>.app` (or sign and notarize it for distribution). When Pipelab builds it on a macOS machine it does this ad hoc signing itself; on Linux or Windows it cannot, and leaves the app unsigned. Native modules and other host tool requirements can affect cross-target builds.

## Prebuilt packages

A prebuilt Electron package can take the place of a build. It is Electron and the Pipelab runtime, packaged once per platform and published as a GitHub release, the same for every project. The **Electron (prebuilt)** build (`@pipelab/plugin-electron/prebuilt`) downloads the package of each target, keeps it in the tools cache (a release tag does not change), and makes a copy of it the project's own. It does not run Electron Forge, install packages or download Electron, and it needs no particular host: Windows, Linux and macOS targets all build anywhere.

It is not offered in the **New build** list. Write it into the workflow file with `"engine": "@pipelab/plugin-electron/prebuilt"`, the same `config` as the Electron build it replaces, and the release to use:

```json
{
  "engine": "@pipelab/plugin-electron/prebuilt",
  "config": {
    "name": "My Game",
    "prebuiltRepository": "owner/electron-prebuilts",
    "prebuiltVersion": "v1.2.0"
  }
}
```

### What is applied to the copy

Everything Electron Forge produces for a project is written into the copy from the same settings:

| Platform | Applied                                                                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All      | The web app, the settings in `config.cjs`, the custom main code, `package.json`, `pipelab.json`, the icon file the app points at.                                                                   |
| Windows  | The executable is renamed, and its version resource (name, description, company, copyright, versions) and icon are rewritten. Doctor is written when enabled. **Patch executable** runs afterwards. |
| macOS    | The `.app`, its executable and its helper apps are renamed, helper bundle ids follow **Bundle id**, and `Info.plist` gets the name, id, versions, copyright, category and icon.                     |
| Linux    | The executable is renamed.                                                                                                                                                                          |

Name, icon (an `.ico` on Windows, an `.icns` on macOS), bundle id, version, copyright, author, description and the rest of the Electron settings therefore work as they do with the Electron build.

### What a prebuilt does not offer

The build stops, naming the setting, when it asks for something that a copy cannot do: **Custom packages**, **Ignore** patterns, **ASAR packaging**, or an **Electron version** other than the one the prebuilt has. Use the Electron build for these. The Electron version of a release is fixed by the release, so pick the release tag that has it.

On macOS the app inside the `.app` bundle changes and its name changes, so any code signature in the prebuilt does not hold. Sign and notarize after the build when you ship outside Steam; Pipelab does not sign.

### Publishing prebuilts

A release holds one asset per target, named `electron-<target id>.tar.gz` (`electron-windows-x64.tar.gz`, `electron-macos-arm64.tar.gz`, and so on). Each is the folder an Electron build produces with ASAR packaging off, with a `pipelab-prebuilt.json` file at its root:

```json
{
  "schema": 1,
  "name": "Placeholder",
  "version": "1.2.0",
  "electron": "39.2.3",
  "platform": "win32",
  "arch": "x64"
}
```

`name` is the product name the package was built with (it names the executable, or the `.app` on macOS), `platform` is `win32`, `linux` or `darwin`, and `arch` is `x64` or `arm64`. Pack the folder with `tar -czf` so symbolic links, which a macOS app needs, are kept. The repository must be public.
