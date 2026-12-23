# Wyrmlight

**One castle. One dragon. One last light.**

A base builder, tower defence and roguelike in one, made for phones and tablets. It also plays with a mouse and keyboard.

## How it plays

- **By day** you raise land out of the gloom, build farms, mines and towers, and upgrade your keep. Every tile you raise is also a road for the enemy.
- **By night** you *are* the dragon. Drag anywhere to fly; it breathes fire by itself. **Dive** dashes through foes, **Inferno** burns everything near you. Blue souls make you stronger: pick one of three boons each level, and combine them into fusions.
- **Giants** arrive on nights 4 and 8.
- **From day 6** you can storm the citadel: break its three wards, then the Heart. On day 12 there is no more waiting.
- **Win or lose**, you keep embers. Spend them on the Wyrm's stars for new buildings, new dragons and lasting power. Winning unlocks harder levels of Dread.

The castle is saved every dawn.

Keyboard: WASD or arrows to fly, Space to dive, E for Inferno, N for nightfall, Esc to pause.

## For developers

```
npm install
npm run dev       # local server
npm test          # rules engine tests
npm run balance   # bots play many runs and print win rates
npm run build     # one self-contained dist/index.html
```

- `src/sim`: the rules, with no graphics, so bots and tests can play it. All numbers live in `defs.ts`.
- `src/render`: three.js scene, procedural models, particles and post-processing.
- `src/ui`, `src/audio.ts`: screens, and sound made in code.
- `src/main.ts`: ties them together: flow, input, camera, loop.

Pushing to `main` builds the game and publishes it to GitHub Pages.
