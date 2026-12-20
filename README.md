# Aurora Courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/devilblessu6-afk/aurora-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/devilblessu6-afk/aurora-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Aurora Courier** is a tiny mail plane flying the polar night under
the northern lights. Thread the golden post rings, dodge storm rocks
and startled geese, grab fuel cans, ride the wind, and bring every
letter home to the lantern runway. Every pixel and sound is drawn or
synthesised in code — no assets, no network, no build step.

- **Three legs, one route** — Fjord of Lanterns, the Howling Gap and
  Aurora Straight, each windier and rockier than the last, with a
  relay hut between legs that tops up fuel and patches the hull.
- **Rings are the job** — each golden post ring carries a wax-sealed
  letter; threading rings back to back builds a combo worth more
  points, and skimming a storm rock earns a near-miss bonus.
- **A plane with manners** — WASD, arrow keys or the mouse steer;
  Shift boosts (and burns fuel), Space rings the mail bell to scatter
  geese, P pauses and M mutes. Three difficulties on the title screen.
- **A living sky** — layered aurora ribbons, twinkling stars, a
  crescent moon, parallax mountains, lantern-lit cabins, reflections
  on the fjord, and a scarf that reports the weather for free.
- **Complete arc** — title screen, full HUD (score, letters, rings,
  combo, hull, fuel, route ribbon, wind), pause, and win and loss
  screens with a full flight report.

## Run it

```sh
# Play: open game/index.html in a desktop browser, or serve it:
python3 -m http.server 8080 --directory game
# Peek at each screen without flying: game/index.html#title,
# #play, #win or #loss
# Hand-in dossier (what make.fun's grader runs):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
