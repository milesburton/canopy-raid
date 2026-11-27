# Canopy Raid

An original jungle helicopter strike game for the browser, in the spirit of early 1990s
console strike games. It uses no code, art, sound or names from any commercial game; models are
built in code and sound is synthesised. All places and people are fictional.

**Play it: <https://milesburton.com/canopy-raid/>** (needs a keyboard and a browser with WebGL)

## Run it locally

```bash
npm install
npm run dev
```

Open the address shown. Add `?demo` to watch the computer fly, or `?demo&speed=8` to
fast-forward it.

| Key                 | Action                                |
| ------------------- | ------------------------------------- |
| W / S or Up / Down  | Fly forwards and back                 |
| A / D or Left/Right | Turn                                  |
| Q / E               | Slide sideways                        |
| R / F or PgUp/PgDn  | Climb and descend                     |
| Space               | Cannon                                |
| J or Z              | Rockets                               |
| K or X              | Guided missiles                       |
| Hover slowly        | Winch up supplies and people          |
| M / P / N           | Mission map / pause / sound on or off |

## Mission 1

Destroy two radar stations, break open the prison camp, fly four captives to base and level the
command post, then land. Missile sites reach further while any radar stands. The base repairs and
refuels you. Three aircraft.

Height matters. Rifles and truck guns cannot reach above the gun ceiling, missile sites cannot
see or follow a low aircraft, flak reaches everywhere, and you must be low to winch or land. Trees
push the aircraft up, so find a clearing to get right down.

## Scenery

The forward base has earth-filled barrier walls with a gate, corner watchtowers, a landing pad, a
hangar, tents, a command post and mast, containers, fuel bladders, trucks and a parked
helicopter. Its buildings and the trees are obstacles that hold the aircraft up. Tracks and bridges
link the sites. The layout is generic and invented: it is not a real place or installation, and this
is a game, not a validated training simulator.

## Layout

- `src/sim/`: game rules as pure functions of state, input and time step. Tuning is in `rules.ts`.
- `src/render/`, `src/ui/`, `src/audio.ts`: three.js view, interface and sound.
- `src/sim/autopilot.ts`: a computer pilot, used by demo mode and to test that the mission can be
  completed.

## Checks

```bash
npm run check      # lint, typecheck, unit tests with coverage
npm run test:e2e   # builds, then plays in a headless browser
```
