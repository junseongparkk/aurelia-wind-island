# Aurelia: Island of Wind

A browser-based 3D action-adventure game set in an open world of wind, snow, fire, sky, sea, sand, spores, and clockwork. Explore the central Wind Island — Whispering Meadow, Windy Path, Forgotten Ruins, Altar of Starlight, Crystal Ravine, and Lighthouse Citadel — then cross the seven great causeways to the **Frostpeak Snowfield Ruins**, the **Ashfall Volcano · Obsidian Canyon**, the **Skyborne Floating Temple**, the **Abyssal Coral Trench**, the **Golden Desert · Pyramids**, the **Luminescent Mushroom Forest**, and the **Ancient Clocktower Ruins**. Fight slimes, frost wolves and elemental guardians, grow from a single-jump wanderer into a dashing, gliding, double-jumping hero, master a three-branch skill tree with four unlockable active skills, and face eight bosses: the Ancient Knight Arkas, the Frost Colossus Ragnir, the Ashen Lord Volkar, the Storm Paladin Jen, the Abyssal Kraken Abyssos, the Sun Lord Rahor, the Ancient Forest King Sylvanus, and the Automaton Lord Chronius.

See [`WORLD_DESIGN.md`](WORLD_DESIGN.md) for the full world layout, biome routes (entrance → landmark → rest/reward → boss arena) and the step-by-step mobility unlock map.

## Play

Play directly in your browser on GitHub Pages:

https://junseongparkk.github.io/aurelia-wind-island/

Or open `index.html` locally in a modern browser. No build step or server is required.

## Controls (v10–v11 — two switchable presets)

Two keyboard presets can be switched at any time from the **title-screen buttons** or the **⌨️ toggle button in the in-game HUD**. The choice is saved in `localStorage` (`aurelia_key_preset`); when nothing is saved the default is **Hollow Knight style (arrow keys)**. Switching immediately updates the HUD skill-slot labels, bottom hint bar, title legend, skill/relic/journal texts, warp list and stele/dummy hints. Touch controls are unchanged.

| Action | Preset B — Hollow Knight style (default) | Preset A — Standard (WASD) | Touch |
| --- | --- | --- | --- |
| Move | Arrow keys ↑ ↓ ← → | WASD + arrow keys | On-screen joystick |
| Jump / Double jump / Glide | Z (or Space); hold while airborne to glide | Space (hold to glide) | 🪶 button |
| Attack / Air attack / Sword Clash | X | J or Z | ⚔️ button |
| Roll / Air Dash | C | Shift | 🌀 / ⚡ button |
| Sword guard (block with the blade; timed parry knocks enemies back) | V | K / L / F (or right-click) | ⚔️ button |
| Heal | A | H or R | 💚 button |
| Magic | S | U | ✨ button |
| Interact (NPC, warp stone, stele, chest, dummy) | D | E | on-screen prompt |
| Active skills 1–4 (Crescent Blade Wave, Tempest Whirlwind, Skybreaker Slam, Starfall Meteor) | Q / W / E / R (also 1–4) | 1 / 2 / 3 / 4 | 🌙 🌪️ ☄️ 🌠 |
| Skill tree | T or Tab | T or Tab | 🌟 button |
| World map & fast travel | M | M | tap minimap |
| Exploration journal | B | B | 📖 button |
| Call the guide fairy (next objective / lead the way) | G | G | 🧚 button |
| Close modal | Escape | Escape | ✕ button |
| Sound / BGM toggle | 🔊 button | 🔊 button | 🔊 button |

## Features

- **Open world ~42× larger** (radius 84 → 545, ~933,000 m²): the central island sits in a moat with seven causeways leading to seven themed biomes
  - **Frostpeak Snowfield Ruins** — falling snow, glacier pillars, frozen colonnade arena; frost wolves, frozen guardians; boss **Frost Colossus Ragnir**
  - **Ashfall Volcano · Obsidian Canyon** — glowing lava rivers and pools, obsidian spires, ember/ash weather; lava golems, flame knights; boss **Ashen Lord Volkar**
  - **Skyborne Floating Temple** — floating platforms linked by marble bridges, five updrafts, cloud sea; sky sentinels; boss **Storm Paladin Jen**
  - **Abyssal Coral Trench** — glowing emerald/teal corals and kelp forests, giant clams with pearls, a sunken marble arcade bridge, a spinning kraken vortex arena; deep-sea warriors and fishmen; boss **Abyssal Kraken Abyssos**
  - **Golden Desert · Pyramids** — sand dunes with crest shading, a palm oasis, a stepped temple causeway guarded by sphinx statues and braziers, three stepped pyramids, a sand ravine to dash across, a floating sun disc; mummies and scarab guardians; boss **Sun Lord Rahor**
  - **Luminescent Mushroom Forest** — giant glowing mushrooms, a crystal pond, lantern posts and an old-tree altar; spore sprites and mushroom golems; boss **Ancient Forest King Sylvanus**
  - **Ancient Clocktower Ruins** — a brass gear gate, a broken clock bridge you cross over spinning cog tiles, steam pipes and vents, a giant clock-face floor with roman numerals and moving hands, a clocktower with four faces; gear golems and clockwork knights; boss **Automaton Lord Chronius**
- **Progressive mobility (ability gating)** — start with walking and a single jump only; earn **Dash**, **Glider**, and **Double Jump** in order through the first stele / Lighthouse Citadel elite, the Frost or Desert boss, and the wind skill tree or Sky boss; exploration hints appear near places you cannot reach yet
- **Air attack** — attack in mid-air for a dedicated airborne slash with a brief hover and forward drift; chains smoothly from jump and hits ground or airborne enemies
- **Slow Hollow-Knight-style growth (v12)** — no level or XP system at all: defeating mobs only drops a small handful of wind crystals (Geo-like currency). You grow through (1) boss relics and awakenings, (2) ancient crystals and sanctum reward chests found while exploring, and (3) slow, expensive unlocks bought with wind crystals — skill tree nodes cost 12 → 20 → 32 → 48 → 64, and the blacksmith sharpens the sword for 25 / 45 / 70 crystals (+6% attack each). Active skills 1–3 unlock from the skill tree, and active skill 4 (**Starfall Meteor**) is the blade tree's capstone
- **Performance**: terrain is split into 736 vertex-coloured chunks and all trees, grass, flowers, rocks, corals, kelp, mushrooms, cacti, and static gears are instanced (`InstancedMesh`); distant chunks, prop groups, biome groups, and enemies are culled by distance
- **World map (M / minimap)** — local radar minimap plus a full world map showing all seven biome regions, causeways, springs, steles, updrafts, warp stones (gold when unlocked), all eight bosses, and your position; tap any unlocked warp stone to fast-travel
- **Warp stones** — one per biome hub; interact up close to unlock (+2 wind crystals), then warp instantly from the map
- **Ancient steles, springs & treasure chests** — thirteen lore steles (+3 wind crystals each on first read), recovery springs, ornate pots, golden ancient chests (+6 crystals, +4 max HP), and high-ledge / giant-mushroom bonus chests placed across every biome
- **Wind crystals & three-branch skill tree (T/Tab)** — earn wind crystals from mobs (1–2 each), chests, steles, warp stones, ancient crystals (+2 each, +2 max HP per 4), named enemies (+8), sanctum reward chests (+10) and bosses (+24–28)
  - **Blade**: attack +15%, range/riposte +18%/+30%, unlocks **Crescent Blade Wave** [1], **Full Moon** (3-way crescents + explosion), **Starfall Meteor** [4]
  - **Ward**: wider perfect-parry window & cheaper guard, **reflect shockwave**, lifesteal up, **Guardian's Wrath** (longer stun, stun damage +25%, +100% reflect)
  - **Wind**: +8 max HP & +25 stamina, glider speed/lift up & stamina cost down, stronger/faster heal, **Tempest Heart** (unlocks Whirlwind [2] & Skybreaker [3], −25% active cooldowns), **Double Jump**
- **Eight bosses** with distinct colours, orb patterns, stats, and arena rules (boss resets if you leave the arena); first kill shows a victory overlay with boss progress N/8 and grants wind crystals, a relic awakening, max HP and attack bonuses
- **Theme BGM** — a violin-led soundtrack: the original Wind Island violin theme plus seven biome tracks (frost, volcano, sky, coral, desert, mushroom, clock), cross-faded automatically when you enter a biome or warp, linked to the sound toggle
- **Two switchable keyboard presets (v10)** — Hollow Knight style (default: arrows + Z/X/C/V + A/S/D + Q/W/E/R) or Standard WASD (WASD + Space/J/Z/K/L/F/Shift/U/H/R/E + 1–4), saved in `localStorage` and selectable on the title screen or the in-game ⌨️ HUD button, with every key hint and label synced live
- **Combat pacing & Sword Clash rebalance (v12)** — basic attacks are heavy and deliberate: the swing plus recovery totals 0.44–0.46 s (0.60 s finisher), inputs are edge-triggered (holding the key does not auto-fire), there is no attack buffering or mash-chained combo, and a post-swing recovery cooldown blocks the next press. Attack speed gradually improves with combat skills, relics and the animation growth tier (down to about 0.68×, ~0.30 s interval). **Sword Clash** is now a precision tool: its window is only the first ~0.10 s of the swing (air 0.09 s), a successful clash starts a 0.8 s internal cooldown so mashing X cannot negate everything, mob stagger is 0.22 s (+0.06 p2, +0.08 p4) and bosses only bounce for 0.12 s; mistimed swings take normal damage. The animation growth tier now rises slowly from unlocked relics/awakenings and skills only (tier 0 → 3; no level).
- **Sword-only hero & readability pass (v11)** — the hero's shield is gone: the right hand raises the sword diagonally across the body to guard. A timed sword guard parry knocks the attacker back (melee mobs and bosses) with a silver-blue shockwave, while **Sword Clash** stays Hollow Knight-style (negate the hit, spark, short stagger — no push, so combos keep flowing). Air guard and air clash (jump parry) work from the start; skill `p2` upgrades them with air-hang, a small rebound and double-jump reset. Every enemy attack is telegraphed (early-zone windup 0.86 s, mid 0.62 s, late 0.50 s) with red/gold warning rings and lanes; slime body-contact damage is gone. Early-island enemies are trimmed to ~47% (9 slimes / 4 guardians, wider spacing) while later biomes stay unchanged. Sword trails, clash sparks and guard shockwaves scale up with skill-tree and relic investment (restrained at base, flashier as you grow).
- **Guide fairy Lumi & the Wind Road (v13)** — the camera now opens facing the south exit, and a glowing wind-road leads from the spawn: the **South Gate** arch (hanging sign 「남문 · 등대 성채 · 별빛 제단」) → the plank bridge → a paved fork plaza with two arrow signposts (**← Ancient Ruins · Crystal Ravine** / **Star Altar · Lighthouse Citadel →**), lantern posts, wind pennants, flowing rune rings along the paving, soft light pillars over every landmark, boulders that block the creek around the bridge, broken stone walls, boulder clusters and tree groves that turn the open meadow into readable corridors with 2–3 real choices. The guide fairy **Lumi** hovers by your left shoulder, leans toward the next objective and flies ahead for a moment with a trail of light when you press **G / 🧚** — or automatically after ~7.5 s without getting closer to the objective — showing a one-line hint. She steps back and stays quiet during boss fights and NPC dialogue.
- **Dungeon-style boss seals (v13)** — every boss room (all seven sanctum dungeons, the Lighthouse Citadel and the Star Altar ring) is sealed by a rune gate with three floating lanterns and a counter badge. Three guardian mobs guard the approach (corridor / causeway); every kill sends a wisp of light into the gate that lights one lantern, and when the last guardian falls the seal shatters (shake, rings, burst, banner) and the boss wakes. A HUD badge shows 「🔒 … 봉인 — 수호 몹 n / 3 처치」 near an unbroken seal; progress is saved (`progress.guardKills` / `progress.gates`).
- **Collision engine rewrite (v13)** — one collider per solid, matched 1:1 to its rendered mesh (ravine boulders, instanced rocks, village fence, training-yard palisade, signposts, bridge rails and pond stones now have colliders that fit what you see). Moves are split into substeps of at most 0.4 × radius (no tunnelling on dashes / rolls / knockback), up to 8 relaxation passes per substep (no sticking), and a last-resort eject pushes the hero to the nearest free spot if ever buried. Teleports (respawn, warp, village return) are resolved before the first frame.
- **Knockback & Sword Clash balance (v13)** — guard-parry knockback is cut to ~40 % (16 → 6.5) and now scales by target tier: slime ×1.0 · wolf / regular guardian ×0.65 · elite / scarab / flame ×0.45 · named ×0.40 · boss ×0.16. Melee hits use the same tier multiplier; **all ranged attacks deal zero knockback** (crescent waves, wave explosions, starfall meteors, magic waves, reflected orbs, reflect shockwave). Sword Clash now mostly just negates one enemy attack: base stagger 0.04 s (p2 +0.02, p4 +0.03), boss bounce 0.03 s, clash mana gain removed, frost-relic freeze trimmed, air-clash bonus lowered — while the presentation is brighter: more platinum/gold cross sparks, double flash rings, stronger hit-stop / camera kick / zoom, and a cleaner metallic “ting”.
- Toon-shaded WebGL world, sword guard & perfect guard-parry with heavy knockback, sword clash, riposte finisher, knockback, lifesteal & heal, telegraphs for every enemy attack, hit-stop, camera shake, zone banners, keyboard and touch controls (touch layout with zero overlap)

## Tech Stack

- JavaScript (vanilla, no framework, no bundler)
- [Three.js](https://threejs.org/) r147, bundled locally as `three.min.js`
- HTML5 Canvas and WebGL, HTML5 Audio for BGM

## Project Structure

- `index.html` — page layout, HUD, modals (world map, skill tree), and UI overlays
- `game.js` — game logic and rendering
- `WORLD_DESIGN.md` — v5 world layout, biome routes, and mobility-unlock map
- `three.min.js` — Three.js r147 library
- `town-violin-theme.mp3` — Wind Island main theme (violin)
- `bgm-frost.mp3`, `bgm-volcano.mp3`, `bgm-sky.mp3`, `bgm-coral.mp3`, `bgm-desert.mp3`, `bgm-mushroom.mp3`, `bgm-clock.mp3` — per-biome violin-led themes

## License

MIT — see [LICENSE](LICENSE).

Three.js is distributed under the MIT License (Copyright © 2010–2022 Three.js Authors).
