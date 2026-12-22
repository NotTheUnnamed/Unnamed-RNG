# Unnamed’s RNG 2.0.0

[Run the local build](#run-locally) · [Release notes and verification](RELEASE.md)

![Unnamed’s RNG](art/logo.webp)

Roll for titles, collect potions and work toward Seasoned. Guests save locally in the current browser’s IndexedDB. Signing in with Discord loads the account save and keeps a separate local copy. When you first sign in to an empty account, you can copy your existing guest progress. Signing out returns to your separate guest game. Open **Settings → Data / Save** for sync status, device backups, file exports or v1 imports.

## Controls

- **R** rolls from any game section. **A** opens Auto Roll or toggles it throughout the game, including during cutscenes. Rolls wait until the cutscene ends. Unlock Auto Roll at 1,000 rolls with one Lucky Potion and one Speed Potion.
- Cutscenes start at 1 in 100 by default. They range from a brief reveal for 1 in 100 to 999 rolls to title-specific sequences for 1 in 10 million to 999,999,999 rolls. Change your minimum odds in **Settings → Cutscenes**.
- **H** hides or restores the roll interface. The restore button appears as the cursor comes within 333 pixels of it. **Esc** closes a dialog, skips a reveal or returns to the previous screen. Click or tap outside a dialog to dismiss it.
- Hold **Shift** in **Potions → Inventory** to change **Use** to **Use all** for each potion stack.
- Claim pass level 500 to choose one original bundle per season in **Potions → Legacy bundles**. Unused choices carry over. Halloween Frights and Winter Fest require their respective events. Descended Power has a 10-season cooldown starting when claimed.
- Select the version countdown for the live UTC calendar. Select any title for its odds, artwork and availability.
- **Titles → Storage → Rarity** lists Discord titles first, then gated titles, then the rest by rarity. The newest copy goes first within each aura. **Recent** shows the newest copies across all auras. A highlighted border marks new discoveries until you select the title or choose **Mark all seen**. Acquisition times use your device’s time zone, including daylight saving time on the acquisition date. Older copies without timestamps use the roll number for sorting. Lock a copy to protect it from crafting or discarding. The equipped copy is also protected.
- Select your profile below **Unnamed’s RNG** to sign in or out of Discord. New Supporters unlock the **Supporter** title with the Petrichor theme and receive 30 Potion Crates. Supporters on the roster before the gift update receive a one-time batch on their next verified login with 20 Halloween Crates, 50 Potion Crates, 10 Descendent Potions, 100,000 Lucky Potions, and 100,000 Speed Potions. A popup lists new role rewards when you receive them. While signed in, Supporters also get **1.3× final luck** with any title equipped. The gold **S** multiplies luck after other boosts, so 2× becomes 2.6×. Pause boosts suspends the luck multiplier. Supporters also receive 1.3× XP and reward quantities from quests, the pass, achievements, bundles, drops and crates. Stacks round to the nearest whole item. Single-unit rewards accumulate fractional bonuses per item.
- The **Supporter** tab lists perks, current and recent rewards, and the monthly **Supporter Starter Bundle** claim. Monthly claims reset on the first at 17:00 UTC. Join-in gifts expire 24 hours after publication, and only the latest gift is eligible. Annual events and Season Pass boundaries also change at 17:00 UTC.
- **Titles → Collection** shows each known title once. Discoveries stay in the Collection after every copy has been used or discarded.
- **Daily quests** refresh at 00:00 UTC. Claim each quest for Season XP and items. Complete all four for an extra 500 XP and 20 Potion Crates, or 20 Halloween Crates during Halloween. During Halloween, all Season Pass crate claims also give Halloween Crates. Open saved crates year-round. They can drop Bloody and Pumpkin potions and carry over if unopened. Open up to five crates at once. Master and Roll volume control the reel sounds.
- Each active event has its own buff icon and grants **1.2× final luck**. Overlapping event buffs multiply together. Event inventory achievements track 100, 200, 500 and 1,000 stored event titles.
- **Backquote** or the terminal button opens the console. Type `help` for available commands. Admin commands such as `giveXP` and `giveItem` require a verified Discord session. `simulate 2032-04-01` opens a temporary sandbox for admins.
- **Stats → Achievements** shows progress and rewards. Select an achievement and claim its potions and Season XP once. Your highest collector tier applies automatically. The trophy in the buff bar shows its luck and speed bonuses and opens the matching achievement.
- Each roll equips its new copy. Titles with odds of 1 in 100 or rarer play music. On April 1 UTC, every title has music. Set an odds threshold or skip tiers in **Settings → Gameplay** to keep your current title and music on matching rolls. First discoveries and favorites still go into storage. You can also equip a copy in **Titles → Storage** or use **Replay** to see its reveal.
- Hover or focus a buff next to the console for its effect and remaining duration. Select **+** to see all effects and pause or resume boosts.
- **Unnamed’s Pass** increases potion and spoid stacks as the XP cost rises. Every tenth level includes a premium drop and a triple stack. Every 25 levels awards an additional Potion Crate. Base roll XP rises from 1 to 2 at 1 in 100, 5 at 1 in 1,000, and 15 at 1 in 10,000, then triples for each tenfold increase in rarity. First discoveries still add 10 XP and every 1,000th roll adds 100.
- **Graphics → Keep the game loaded in the background** is on by default. Turn it off to batch background updates. **Gameplay** controls whether Auto Roll runs in the background. The roll screen updates the result and count as background rolls arrive. For screen sharing, select the game’s browser tab when your sharing app supports tab capture. A suspended browser tab catches up on scheduled rolls when it resumes. Closing the game ends the session. Only one tab can write to the same save at once.
- **Accessibility → Show startup and gameplay warnings** controls the photosensitivity notice and prompts for potion use and quest rerolls. Discard and save confirmations stay enabled.

## Run locally

Use Node 24 or newer. From the repository root run `node tools/serve.cjs` and open [the local game](http://127.0.0.1:4173/). ES modules, the dedicated worker and storage require HTTP on localhost or HTTPS in production. No build or package installation is needed to play.

The first startup caches about 470 MB of local game assets. Select **Start loading** after the photosensitivity notice. A random title song plays while assets load. The gray text at the bottom lets you skip the remaining downloads and play online. A completed cache can launch and roll offline. Regenerate the manifest with `node tools/manifest.cjs` after changing a runtime file.

## Account saves and deployment

1. Provision a durable PostgreSQL database. Use a database role that owns the tables in [backend/schema.sql](backend/schema.sql). Keep the tables private to the backend.
2. Set `DATABASE_URL` or `POSTGRES_URL` in the backend environment to the database connection string, preferably a pooled TLS connection. Install the dependencies in `backend/` with `pnpm install`. Run `node prepare-db.js` in the production environment as the backend build command to create the schema, check a temporary save using separate database connections and clean up the test data. Deploy the **backend first**, including the lockfile, `schema.sql`, `prepare-db.js`, `saves.js` and `api/discord.js`. Then publish the static site. For local automated checks run `node --test tests/*.test.js backend/saves.test.js` from the repository root. The PostgreSQL test uses a temporary PGlite database.
3. Verify sign-in on the deployed game, check **Settings → Data / Save → Sync now**, then sign in to the same Discord account in a different browser. Check rolls, individual inventory copies, buffs and quest claims.

Active sessions renew within a rolling 30-day window. Disconnects keep cached progress on the device. A device with no cached account save needs a connection to start. Changes sync about every eight seconds during play and when switching away. Before moving devices, use **Sync now** and check the status, particularly after offline play or a large import. Closing the browser or losing power can interrupt an upload.

The first connected client keeps the Discord account session. Later clients are blocked until that client signs out or closes the game. If the first client loses its connection, its session expires after three minutes without contact. Concurrent offline progress does not merge. A stale upload is rejected. On reload the game loads the cloud version and places divergent local progress in that device’s backup slot. Export the local copy before reloading if you need to preserve both it and an existing backup. Imports, restores and resets while signed in update the account. Guest saves remain separate.

Publish future Supporter join-in gifts at 17:00 UTC. Add each new gift to [game/supporter-gifts.json](game/supporter-gifts.json) with a unique ID, its UTC publication time, and the item quantities. The Supporter page refreshes this list every minute while open, and sign-in checks it before awarding the latest eligible gift.

## Hosting and creator profile

The Discord sign-in service runs independently from GitHub Pages. Deploy the `backend/` directory to Vercel and set these Production environment variables. Keep secret values in Vercel.

| Variable | Value |
| --- | --- |
| `GAME_URL` | `https://nottheunnamed.github.io/Unnamed-RNG/` |
| `DISCORD_CLIENT_ID` | Optional. Defaults to `1406921951196221520`. |
| `DISCORD_REDIRECT_URI` | `https://unnamed-rng-auth.vercel.app/api/discord` |
| `DISCORD_CLIENT_SECRET` | The existing client secret from the Discord Developer Portal. |
| `DISCORD_SESSION_SECRET` | Optional independent encryption key. Use a random 32-byte secret encoded as base64url or hex. By default the service derives a session key from the Discord client secret. |
| `DISCORD_ADMINS` | Optional comma-separated `username:userID` pairs. Leave unset for owner-only access. |

Add the exact `DISCORD_REDIRECT_URI` to the application’s OAuth2 redirects in Discord and redeploy the Vercel project after changing its variables. The OAuth callback requests only the Discord identity and the game verifies the current role online for every privileged command. The server keys cloud saves to the verified Discord user ID. The game’s commands enforce these roles through their normal UI and worker, while local save files can still be edited outside the game.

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
