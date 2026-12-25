# Keep Rolling

A downhill arcade time trial on The Mill Road. Ride 720 m as Pip in daylight, then ride as Kit at night beside your recorded line. Earn a keeper at Fern Gate, The Elbow or Last Post by passing within 6 m of Pip and at least 1.2 m apart sideways. Both boards must be on the road.

## Play

Run `npm start` with Node.js 22+ and open http://127.0.0.1:5173/skate/ in a WebGL 2 browser. Run `npm test` to check handling, timing and scoring. The game is a static site with relative paths. GitHub Pages can serve the root of `main` directly. No build, package installation or external assets are needed.

| Action | Keyboard | Gamepad |
|---|---|---|
| Lean | A / D or ← / → | Left stick |
| Tuck | W or ↑ | RT |
| Drag | S or ↓ | LT |
| Wave | Space | A |
| Cycle helmet, low chase and high chase cameras | C | X |
| Retry approach / hold one second to restart | R | Y |
| Pause | Esc | Start |

Gravity gets you moving. The 17 bends include a 112° left at the Elbow and two linked switchbacks after the halfway point. Lean in before the apex and release early. Drag overrides tuck. On a night retry you start alongside Pip about eight seconds before the camera.

The helmet view follows your lean. Cycle views during a descent or choose a camera in Settings. Reduced motion keeps the horizon steady. Settings also include remappable keys, toggle controls and a wider timing window.

Finish both rides for a 35-second film, including any missed shots. Wave together during a keeper at Last Post for an alternate ending. Save the cut to revisit it from the title screen. One film is kept in this browser, and saving again replaces it.

## Project

- `src/ride.js` defines the route, fixed 120 Hz simulation, 30 Hz recordings and shot rules.
- `src/hill.js`, `src/rider.js` and `src/view.js` generate and render the course and riders.
- `src/main.js` handles input, presentation and storage. `src/audio.js` synthesizes wheel, wind and shutter effects.
- `vendor/` includes Three.js r180 (MIT) and Latin subsets of Anton, Barlow and Barlow Condensed (SIL Open Font License). License texts are included.

The design document and music video were references only. No video, soundtrack or source frames are bundled.
