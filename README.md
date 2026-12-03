# lintas-senja

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/andreprasetiy/lintas-senja/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/andreprasetiy/lintas-senja/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Lintas Senja ("crossing at dusk") is a 3D arcade racing game that runs in a desktop browser from
static files. You race five rivals over three laps on one of three circuits set in an imagined
Indonesia:

- Sawah Terasering: a ring through rice terraces at dusk, with a hairpin and a chicane.
- Pantai Gunung Api: a fast coastal circuit under a smoking volcano.
- Kota Neon: a night street circuit with square corners and walls close to the road.

Pick one of three cars that drive differently: the light Kancil S1 hatch, the heavy Banteng GT and
the winged Elang P9 prototype. Corners have a grip limit, so arriving too fast at a hairpin makes
you run wide. Brake at the 150/100/50 boards. Hold Space in a corner to drift, and let go to cash
the drift in as a short boost. Shift fires nitro, which refills slowly. Rivals follow their own
racing lines, brake for corners and stay close to you through the race.

Controls: arrows or WASD to drive, Space to drift, Shift for nitro, C to change the camera, R to
reset onto the road, Esc to pause, M to mute. With the mouse, hold the left button to accelerate,
hold the right button to brake and move the mouse to steer. Every menu works with the mouse.

The game is plain ES modules under `game/` with three.js vendored as one minified file. Sounds are
synthesised with Web Audio and textures are painted on canvases at start-up, so the game loads no
files besides its own scripts and makes no network request.

## Run it

```sh
node serve.ts                                  # then open http://localhost:8080
node tools/capture.mjs                         # retake the screenshots with headless Chrome
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier as the grader does
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=ex1hd6e4&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
