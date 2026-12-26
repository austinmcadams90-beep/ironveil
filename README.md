# IRONVEIL

A first-person shooter that runs in the browser (desktop and mobile), built with [three.js](https://threejs.org/).

**Play now:** https://austinmcadams90-beep.github.io/ironveil/ ([remastered](https://austinmcadams90-beep.github.io/ironveil/remastered/) · [classic](https://austinmcadams90-beep.github.io/ironveil/classic/))

| Folder | What it is |
|---|---|
| [`classic/`](classic/) | The full 4-mission campaign: Outer Works, Sublevel 3, Kessel Station and The Core (Overmind boss). Procedural graphics. |
| [`remastered/`](remastered/) | A new four-mission campaign built with real assets: **Outer Works** (a rain-soaked war foundry), **The Veil** (a derelict alien vessel in high orbit), **Ashfall** (the radioactive Kharon exclusion zone) and **The Drowned Spire** (an alien spire at the bottom of the Hadal Trench, with a boss fight against the Mother). Each mission has its own scanned PBR materials, sky, weather, set dressing and key art, and its own enemies: 3D models generated, rigged and animated with Tripo from original concept art. All 13 weapons are Tripo models too, with a pause-screen Armory where you can inspect and test-fire each one. Narrated, skippable story scenes open the game, introduce each mission's enemies, weapons and objective, and close the campaign. Any mission can be played on its own from Mission Select. |

Both versions include 13 weapons, room-by-room encounters, objectives, a local map and pause-screen mission map, recorded sound effects, touch controls with auto-fire on phones, and hidden cheat codes.

## Play locally

The games load ES modules and asset files, so they need a local web server (opening `index.html` directly from disk will not work):

```bash
cd remastered        # or: cd classic
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser. Everything (including three.js) is bundled; no install or internet connection is needed.

## Controls

**Desktop:** WASD move · mouse look · left click fire · right click aim · Space jump · Shift sprint · C/Ctrl crouch-slide · E dash · R reload · F melee · G grenade · Q last weapon · 1–9, 0, -, =, M weapons · Esc pause.

**Touch:** left thumb moves, right thumb looks, the gun fires automatically when the crosshair is on a hostile (toggle in Settings), on-screen buttons for everything else.

## Credits and licences

- Code: written with Claude (Anthropic).
- [three.js](https://github.com/mrdoob/three.js) r160 — MIT licence (`vendor/three/LICENSE`).
- Remastered textures, props and HDRI: [Poly Haven](https://polyhaven.com) — CC0.
- Sound effects: generated with [ElevenLabs](https://elevenlabs.io) sound effects.
- Concept art, mission key art and story paintings: generated with ElevenLabs image generation. Narration: ElevenLabs text to speech.
- Weapon, hand, enemy and prop 3D models: generated (and enemies rigged and animated) with [Tripo](https://www.tripo3d.ai) from that concept art.
