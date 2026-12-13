# The Ninth Tide — Tactics of Vessal

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/haidildariell/ninth-tide-tactics-v2/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/haidildariell/ninth-tide-tactics-v2/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

A complete turn-based tactics game built for make.fun. Five heroes hold the reef
city of Vessal against the rising sea: on round 3 the tidal basins surge, and by
the ninth tide only the spires and stone steps are safe.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Static files under `game/`, no build step, no network requests, no assets —
every tile texture, unit silhouette and sound is generated in code
(canvas paths + WebAudio synth).

## The game

- **5 heroes**, each with a distinct silhouette, weapon and ability:
  Sefin the Tidecaller (AoE Tide Surge that roots and soaks), Marra the
  Harpooner (Dragline pull + mark), Bould the Reefguard (Aegis Wall shields),
  Ilya the Stormbow (Piercing Gale), Noor the Mender (Lantern Bloom heal).
- **3 missions**: rout the Drowned Market, hold the four spires for 7 rounds,
  and slay Vesskar the Ninth Mouth — a two-phase boss whose enraged Maw Slam
  telegraphs a 3x3 area a round before it lands.
- **Full tactics layer**: 12x9 grid, movement points + one action (AP),
  blue movement tiles with path preview, red enemy danger zone, enemy intent
  bubbles (who each foe hunts and for how much), and a combat forecast panel
  (hit %, damage, crit, linked-attack bonus, elevation bonus, kill chance,
  counter-attack) before you commit.
- **Terrain that matters**: tide spires (+1 range, never surge), reef rock
  (+2 defence, destructible), living coral (+1 defence, heals, destructible),
  seagrass (slow, submerges late), ruin walls (block sight), stone steps
  (elevation), tidal basins and deep channels that drown whoever stands in
  the surge.
- **Status effects**: rooted, marked, soaked, shield. **Reinforcements**
  crawl from the channels on schedule. **Difficulty select** (Story / Normal /
  Hard), undo move, animation speed toggle, turn-order strip, objective
  tracker, tide gauge with a 3-round forecast, event log, keyboard + mouse
  (arrows + Enter, E end turn, U undo, F speed, D danger, M mute).

## Layout

- `game/index.html` + `game/src/` (`data.js` definitions, `art.js` procedural
  drawing, `main.js` rules/AI/render/input)
- `main.ts` hands the game in via `vendor/makefun-game.ts` (dossier)
- `screenshots/` — four real renders (`?shot=start|play|boss|end&seed=1`)
