# IRONVEIL

A first-person shooter that runs in the browser (desktop and mobile), built with [three.js](https://threejs.org/).

**Play now:** https://austinmcadams90-beep.github.io/ironveil/ ([remastered](https://austinmcadams90-beep.github.io/ironveil/remastered/) · [classic](https://austinmcadams90-beep.github.io/ironveil/classic/))

| Folder | What it is |
|---|---|
| [`classic/`](classic/) | The full 4-mission campaign: Outer Works, Sublevel 3, Kessel Station and The Core (Overmind boss). Procedural graphics. |
| [`remastered/`](remastered/) | Mission 1 rebuilt with real assets: scanned PBR materials, props, HDRI moonlight, all 13 weapons as 3D models generated with Tripo from original concept art (with a pause-screen Armory to inspect them), enemies generated, rigged and animated with Tripo from the same concept art, SMAA anti-aliasing and (Ultra) ambient occlusion. More missions to follow. |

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
