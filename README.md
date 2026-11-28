# Canopy Raid

An original jungle helicopter mission for the browser, presented like a flight simulator, with
rules in the spirit of early 1990s console strike games. It uses no code, art, sound or names from any commercial game; models are
built in code and sound is synthesised. All places and people are fictional.

**Play it: <https://milesburton.com/canopy-raid/>** (needs a keyboard and a browser with WebGL)

## Run it locally

```bash
npm install
npm run dev
```

Open the address shown. Add `?demo` to watch the computer fly, `?demo&speed=8` to fast-forward
it, or `?view=cockpit` or `?view=overhead` to start in another view. On the development server
only, `?from=x,z,degrees` starts the aircraft somewhere else, which helps when checking scenery.

| Key                 | Action                           |
| ------------------- | -------------------------------- |
| W / S or Up / Down  | Fly forwards and back            |
| A / D or Left/Right | Turn                             |
| Q / E               | Slide sideways                   |
| R / F or PgUp/PgDn  | Climb and descend                |
| Space               | Cannon                           |
| J or Z              | Rockets                          |
| K or X              | Guided missiles                  |
| Hover slowly        | Winch up supplies and people     |
| C                   | View: chase, cockpit or overhead |
| M                   | Mission map                      |
| Esc or P            | Menu and pause                   |
| N                   | Sound on or off                  |

The menu (Esc) pauses the flight and shows the controls, lets you restart or quit, and holds the
settings: sound, starting view and graphics detail (automatic, full or reduced). Settings are kept
in the browser between visits.

## Mission 1

Destroy two radar stations, break open the prison camp, fly four captives to base and level the
command post, then land. Missile sites reach further while any radar stands. The base repairs and
refuels you. Three aircraft.

Height matters. Rifles and truck guns cannot reach above the gun ceiling, missile sites cannot
see or follow a low aircraft, flak reaches everywhere, and you must be low to winch or land. Trees
push the aircraft up, so find a clearing to get right down.

## Views and instruments

The chase view follows the aircraft, the cockpit view looks out from the pilot's seat and the
overhead view is a plan of the ground. All show a heading tape, airspeed in knots, height above the
ground in feet, a box round the locked target and a radar map that turns with the aircraft. Map
distances are in metres.

## Air traffic

Fighter jets, cargo aircraft, surveillance drones and small four-rotor drones fly set routes
overhead. They are scenery: they depend only on the flight time and take no part in the fight.
Their routes are in `src/sim/traffic.ts`.

## Scenery

The land has hills, a river valley and mountains on the horizon (`src/sim/relief.ts`). Flight rules
measure height above the ground, so the aircraft follows the hills.

The forward base has earth-filled barrier walls with a gate, corner watchtowers, a landing pad, a
hangar, tents, a command post and mast, containers, fuel bladders, trucks and a parked
helicopter. Its buildings and the trees are obstacles that hold the aircraft up. Tracks and bridges
link the sites. The layout is generic and invented: it is not a real place or installation, and this
is not a validated training simulator: the flying is deliberately simple.

## Layout

- `src/sim/`: the rules and the world as pure functions. Tuning is in `rules.ts`.
- `src/render/`, `src/ui/`, `src/audio.ts`: three.js view, instruments and sound.
- `src/sim/autopilot.ts`: a computer pilot, used by demo mode and to test that the mission can be
  completed.

## Checks

```bash
npm run check      # lint, typecheck, unit tests with coverage
npm run test:e2e   # builds, then plays in a headless browser
```
