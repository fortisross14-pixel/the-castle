# Wyrmlight

**One castle. One dragon. One last light.**

A base builder, tower defence and roguelike in one, made for phones and tablets. It also plays with a mouse and keyboard.

## How it plays

- **By day** you raise land out of the gloom, build farms, mines and towers, and upgrade your keep. Every tile you raise is also a road for the enemy.
- **By night** you *are* the dragon. Drag anywhere to fly; it breathes fire by itself. **Dive** dashes through foes, **Inferno** burns everything near you. Blue souls make you stronger: pick one of three boons each level, and combine them into fusions.
- **Five worlds, 23 levels.** Drifting isles, a drowned coast, frozen peaks, a glowing spore sky and a red star. Some levels ask you to hold for a number of nights, others to storm the citadel. Each opens the next, and each has three medals to come back for.
- **Every world has its own foes and giant**, from shell crabs to a tripod that steps over your walls. Some levels bend the rules: fog, meteors, a blood moon.
- **Win or lose**, you keep embers. Spend them in four star trees: Flame for the dragon, Stone for buildings, Gold for income and prices, Fate for luck and new powers.
- **A rider sits on your dragon** and fights beside you. Chests won in play hold gear for both: 31 items in six slots, in four rarities, each with levels.
- **Dread** makes a level you have won harder, for more embers and better chests.

The castle is saved every dawn. The game can be installed from its first screen and then opens without a network. Progress lives in one browser; Settings can copy it to another. Settings also shows the version, looks for a newer one, and saves on demand.

Keyboard: WASD or arrows to fly, Space to dive, E for Inferno, N for nightfall, Esc to pause.

## For developers

```
npm install
npm run dev       # local server
npm test          # rules engine tests
npm run balance   # bots play whole campaigns, buying stars and gear as they go
npm run build     # one self-contained dist/index.html
```

- `src/sim`: the rules, with no graphics, so bots and tests can play it. Foes, buildings and boons are in `defs.ts`, worlds in `levels.ts`, star trees in `stars.ts`, items and chests in `gear.ts`, and what lasts between runs in `meta.ts`.
- `src/render`: three.js scene, procedural models, particles and post-processing.
- `src/ui`, `src/audio.ts`: screens, and sound made in code.
- `public`, `src/install.ts`: app icon, manifest and offline copy.
- `src/store.ts`: saving (IndexedDB, with spare copies). `src/version.ts`: version and update check.
- `src/main.ts`: ties them together: flow, input, camera, loop.

Pushing to `main` builds the game and publishes it to GitHub Pages.
