# The Haunted House, in the browser

A remake of the iBoTs iGraphics game: the original photos, story and recordings, now with a flashlight, moving shadows, weather and layered sound.

## Play
Double-click `play.bat` (needs [Node.js](https://nodejs.org)), or run `node serve.mjs` and open http://localhost:8080.
To play on your phone or another computer on the same Wi-Fi, run `pnpm dev --host` and open the Network address it prints.
Opening `index.html` directly will not work; browsers block game files loaded that way.

To put it online, upload this `web` folder to any static host (GitHub Pages, Netlify, itch.io). There is nothing to build.
**First check that you may publish the photos and music**; their sources are not recorded in the project.

## Controls
Mouse or touch: aim the light, click glints. Tab and Enter also reach every clue. `b` or Esc puts a note down. Esc, End or Insert pauses.

## Files
- `src/story.js`: all text, clue positions and credits
- `src/rules.js`: the game rules, with no drawing or sound (a 3D version could reuse this and `story.js`)
- `src/renderer.js`, `shaders.js`, `depth.js`: lighting and depth. `effects.js`: planks, dust, glints
- `src/audio.js`: recordings and generated effects. `ui.js`: menus and notes. `main.js`: ties it together
- `tools/build-assets.sh`: rebuilds `assets` from the original `Pic` and `Sound` folders (needs ffmpeg)

Run the rule tests with `node --test`. Fonts come from Google Fonts, with local fallbacks when offline.
