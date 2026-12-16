---
"@pipelab/providers": patch
---

A Steam upload no longer starts SteamCMD a first time just to check the saved login: the preflight already checks it, and the upload itself reports a lost login. Each upload saves a few seconds, which adds up as the uploads of one SteamCMD install take turns.
