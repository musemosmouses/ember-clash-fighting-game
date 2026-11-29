# Ember Clash — a two-player fighting game

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/musemosmouses/ember-clash-fighting-game/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/musemosmouses/ember-clash-fighting-game/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Ember Clash — 2 fighters, 6 attacks each, 3 stages, best-of-3 rounds, super meter, VS CPU mode.**

An original two-player fighting game that runs offline in a desktop browser
from static files. No network requests, no assets: the fighters, the three
stages and every sound are drawn and synthesised in code.

## The fight

- **KAIRO, the Ember Fist** — fast feet, short reach, relentless hands — vs
  **VESK, the Storm Blade** — slower, longer reach, heavier hits.
- **6 attacks each:** jab, cross, uppercut (launcher), roundhouse, sweep
  (low), and a projectile special (Ember Bolt / Storm Lance) that costs 50
  super meter. Plus block, crouch, jump and dash.
- **Blocking matters:** a low sweep must be blocked crouching, a high
  roundhouse standing; blocked hits still chip. Meter builds as you fight.
- **Real fighting-game rules, learned from Street Fighter / Tekken /
  Guilty Gear:** every move has startup, active and recovery frames — the
  jab is fast and safe on block, the heavies are slow and punishable when
  they whiff, so spacing and footsies decide the neutral. A hit that
  catches the foe mid-swing is a **COUNTER!** (+25% damage, longer
  hit-stop); the first hit of a round is called out as FIRST ATTACK.
- **Ember Rage, the comeback mechanic (Tekken's Rage, ours):** below 25%
  health a fighter burns with a red aura and a RAGE tag — +10% damage,
  70% less chip taken — so a lost round can still turn around.
- **Best of 3 rounds, 60-second clock**, round pips, KO slow-motion, hit
  sparks, damage numbers, combo callouts, screen shake and hit-stop.
- **3 stages:** Ember Forge (torches), Storm Rooftop (rain), Neon Bazaar
  (neon signs) — each with its own palette and parallax skyline.
- **VS CPU (3 difficulties) or 2 players** on one keyboard, with a fighter
  and stage select screen. WebAudio synth SFX and a bass loop; M mutes.

## Controls

| | Move | Jump | Block / crouch | Punch | Kick | Special | Dash |
|---|---|---|---|---|---|---|---|
| **Player 1** | A / D | W | S | F | G | H | Q |
| **Player 2** | ← / → | ↑ | ↓ | , | . | / | Right Shift |

P pauses, R restarts, Enter confirms, mouse clicks work on every menu.

## Play it

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Or open `game/index.html` directly from the files (module scripts need a
server in some browsers; the command above is the reliable way).

## Screenshots

Deterministic scenes, staged by the game's own rules from a fixed seed:

```sh
node shot.mjs   # serves game/, captures ?shot=title|select|fight|ko&seed=1
```

## Entry

Built for the make.fun bounty
[best-two-player-fighting-game-20261129-1200](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200).
`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`dossier.json` with the vendored `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
