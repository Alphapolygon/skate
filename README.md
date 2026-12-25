# Keep Rolling

Race down the 1.72 km Mill Road as Pip or Kit. Change riders on the title screen with the arrows, A/D or the D-pad. Both have identical handling. Your device clock drives the sky, lighting, shadows and automatic headlamp.

## Play

Run `npm start` with Node.js 22+ and open http://127.0.0.1:5173/skate/ in a WebGL 2 browser. Run `npm test` to check handling, timing and scoring. The game is a static site with relative paths. GitHub Pages can serve the root of `main` directly. No build, package installation or external assets are needed.

| Action | Keyboard | Gamepad |
|---|---|---|
| Lean | A / D or ← / → | Left stick |
| Tuck | W or ↑ | RT |
| Drag | S or ↓ | LT |
| Wave | Space | A |
| Cycle helmet, low chase and high chase cameras | C | X |
| Restart run | R | Y |
| Pause | Esc | Start |
| Skip replay | Esc | A or B |

The course drops 407 m through 19 bends, including a 131° left at the Elbow and two linked switchbacks. Tuck on the opening descent for speeds above 120 km/h. Ease off before tight turns, drag to brake and lean in early. Holding tuck through a hairpin can carry you off the road even at full lean. Drag overrides tuck.

Each run shuffles the order, positions, speeds and directions of 18 moving vehicles. Your replay uses the same traffic as your run. Pass SUVs on the open side. Four lifted trucks have room between the wheels for a tucked rider. Stay lined up and hold tuck until your helmet clears the far end, or ride around the truck. A close pass triggers a directional rush of air and a brief camera effect. Reduced motion disables the camera effect. The results count near misses and trucks cleared underneath. The race display has no driving instructions or turn warnings.

Brush the verge and you'll scrub speed. Leave the road at speed or with a hard sideways slide and the rider tumbles off the board. Traffic keeps moving during the tumble. You recover after 2.35 seconds on the open side of any nearby vehicle. The clock keeps running throughout.

The helmet view follows your lean. Cycle views during a descent or choose a camera in Settings. Reduced motion keeps the horizon steady. Settings also include remappable keys, toggle controls for tuck and drag.

Fern Gate, The Elbow and Last Post give cumulative split times compared with your fastest run. The ten fastest finishes are stored in this browser, separate from records from older layouts. Randomized traffic runs have their own leaderboard. Only completed runs count.

Each finish starts an automatic replay with roadside, tracking and chase cameras. Choose **Skip to results** to see your peak speed, splits and rank. Select **Watch replay** for another viewing. The recording stays in memory until you start a new run, return to the title screen or close the tab. Reduced motion uses a steady chase camera in replay.

## Project

- `src/ride.js` defines the route, fixed 120 Hz simulation, split timing and local rankings.
- `src/hill.js`, `src/rider.js` and `src/view.js` generate and render the course and riders.
- `src/replay.js` records poses at 30 Hz and at race events, interpolates them and chooses camera positions.
- `src/motion.js` draws dust and debris. `src/lens.js` applies a WebGL camera effect to the game world.
- `src/traffic.js` defines vehicle movement, collisions and truck clearances. `src/vehicles.js` models the vehicles and rotating wheels.
- `src/crash.js` simulates the tumbling rider with distance constraints and ground contacts.
- `src/main.js` handles input, presentation and storage. `src/audio.js` synthesizes wheel, wind and impact sounds.
- `vendor/` includes Three.js r180 (MIT) and Latin subsets of Anton, Barlow and Barlow Condensed (SIL Open Font License). License texts are included.

The design document and music video were references only. No video, soundtrack or source frames are bundled.

For a new Pages release, update the matching version strings in `index.html` for CSS, the entry script and module imports. This keeps older cached scripts from loading against a new interface.
