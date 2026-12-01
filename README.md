[![Emberwild — best survival game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/yiw8551/emberwild/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/yiw8551/emberwild/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Emberwild — a survival game

A top-down survival game for the make.fun **best-survival-game-20261130-2200** bounty.
You are Ash, the last keeper of the Emberwild: gather wood, stone, berries and
fiber by day, craft a campfire, walls, a spear and snares, and survive the wolves
and night wisps that own the dark.

## Play

Open `game/index.html` in a desktop browser (no network needed) or run
`node serve.ts` and open http://localhost:8080.

- **WASD / arrows** — move
- **E** — gather (wood, stone, berries, fiber, mushrooms)
- **1–4** — craft: Campfire / Palisade Wall / Spear / Snare Trap
- **Q** — eat · **Click / Space** — attack · **B** — backpack · **M** — mute

Day/night cycle: days are for gathering and building; at night wolves hunt in
packs and wisps drift in. A lit campfire keeps wolves away and slowly heals you.
Snares catch rabbits overnight.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to `/output`
and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`.

## License

MIT — see LICENSE.
