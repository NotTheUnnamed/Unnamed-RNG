# Unnamed’s RNG 2.0.0

[Run the local build](#run-locally) · [Release notes and verification](RELEASE.md)

![Unnamed’s RNG](art/logo.webp)

Roll for titles, collect potions and work toward Seasoned. The game saves automatically in the current browser. Open **Settings → Data / Save** to make a backup, export progress or import a v1 download. Moving between browsers, devices or different Pages domains requires a file transfer. Keep your old export until you have checked the migrated inventory.

## Controls

- **R** rolls and **A** opens or toggles Auto Roll. Unlock it permanently at 1,000 rolls with one Lucky Potion and one Speed Potion.
- **H** hides the controls. **Esc** closes a dialog, skips a reveal or returns to the previous screen.
- Select the game name to open the original farewell. Each of the five legacy bundles has one free final claim in **Potions → Legacy bundles**.
- Select the version countdown for the live UTC calendar. Select any title for its odds, artwork and availability.
- **Titles → Storage** lists each copy with its roll number, luck and acquisition time when available. Lock a copy to protect it from crafting or discarding. The equipped copy is also protected.
- **Titles → Collection** shows each known title once. Discoveries stay in the Collection after every copy has been used or discarded.
- **Daily quests** refresh at 00:00 UTC. Complete all four to advance the streak and earn one Potion Crate. Open it in **Quests** or **Potions → Crates** to see the odds and draw a stack of potions. Each seven-day milestone multiplies rewards by 1.10. Two unfinished quests can be rerolled per day.
- Open the command prompt with **Backquote** or the terminal button. Type `console` to expand it, `help` for the command reference, `min` to minimize and `exit` to close. The archive is available to guests. After the legacy two-step login, commands affect the active local save. Use `simulate 2032-04-01` for a temporary sandbox, `reset` to return to live play and `logout` to end admin mode. Luck overrides and pending forced rolls are temporary.
- **Stats → Achievements** shows progress and rewards. Select an achievement and claim its potions once. Your highest collector tier applies automatically.
- Each roll equips its new copy and plays its theme. Set an odds threshold or skip tiers in **Settings → Gameplay** to keep your current title and music on matching rolls. First discoveries and favorites still go into storage. You can also equip a copy in **Titles → Storage** or use **Replay** to see its reveal.
- Hover or focus a buff next to the console for its effect and remaining duration. Select **+** to expand more than five effects.
- **Unnamed’s Pass** supports vertical mouse wheels, horizontal scrolling and arrow keys. Every player sees the same rewards for a given season. At 400 ms per roll, level 200 takes about 24½ days of continuous play.
- Background rolling applies while the session stays open. Closing the game ends the session. Only one tab can write to the same save at once.

## Run locally

Use Node 24 or newer. From the repository root run `node tools/serve.cjs` and open [the local game](http://127.0.0.1:4173/). ES modules, the dedicated worker and storage require HTTP on localhost or HTTPS in production. No build or package installation is needed to play.

The first startup caches about 439 MB of local game assets. Select **Start loading** after the photosensitivity notice. During loading, **Skip intro** skips the animation. The gray text at the bottom lets you skip the remaining downloads and play online. A completed cache can launch and roll offline. Regenerate the manifest with `node tools/manifest.cjs` after changing a runtime file.

[The local preview studio](http://127.0.0.1:4173/tools/preview.html) accepts UTC dates and any title. It imports the renderer and calendar without opening the game database, creating a gameplay worker or granting rewards. It only runs on loopback hosts.

For the browser and scene tests, install development tools with `npm install` and `npx playwright install chromium`.

```sh
node --test tests/core.test.js
node tests/browser.cjs
node tests/scenes.cjs
```

The browser test uses an isolated profile and synthetic login. Set `FULL_ASSETS=1` for the full cache, offline reload and audio checks. That mode uses the shipping authentication module and skips the synthetic login. Screenshots go to the ignored `.audit/` directory.

## Hosting and creator profile

The game runs from a static subdirectory. Publish `index.html`, `sw.js`, `game/` and `art/` together on an HTTPS origin. The repository’s public address is [GitHub Pages](https://nottheunnamed.github.io/Unnamed-RNG/). The versioned Font Awesome link has a bundled fallback. Font licenses ship with the fonts.

The local server and function hosts use `/api/creator` with a server-only `DISCORD_BOT_TOKEN`. To configure a separate function host, set the `creator-endpoint` meta tag to its HTTPS URL. Never place the bot token in browser code. On GitHub Pages, or when the endpoint is unavailable, the browser looks up the creator’s public Discord ID through [JAPI](https://japi.rest/discord/v1/user/611204110955446301). If both lookups fail, a local portrait remains available.

The endpoint only queries user `611204110955446301`, returns a restricted set of profile fields, caches responses and honors retry delays. The client uses the [Discord user resource](https://docs.discord.com/developers/resources/user), [CDN conventions](https://docs.discord.com/developers/reference) and [rate limit guidance](https://docs.discord.com/developers/topics/rate-limits). Network and authentication failures leave the game playable. Animated profile media require both motion and photosensitivity settings to permit it.

## Project map

- `game/definitions.js`, `content.js` and `catalog.js` hold the data tables, stable identifiers and lookup maps.
- `game/calendar.js`, `pass.js`, `rewards.js` and `quests.js` calculate the event calendar, season rewards and the daily board.
- `game/rng.js`, `engine.js` and `worker.js` own probability, time and gameplay.
- `game/save.js`, `legacy.js`, `stock.js` and `storage.js` handle migration, individual title records and atomic writes.
- `game/app.js`, `views.js`, `workspaces.js`, `virtual.js`, `controls.js`, `buffs.js`, `crates.js` and `preferences.js` run the interface.
- `game/terminal.js`, `archive.js` and `operator-lab.js` run the console, ARG, live admin commands and isolated simulation.
- `game/preload.js`, `game/asset-manifest.js` and `sw.js` cache the game before the menu opens.
- `game/cinema.js`, `music.js`, `spectacle.js`, `motifs.js` and `palettes.js` present discoveries independently of the worker.

Created by **The Unnamed**.
