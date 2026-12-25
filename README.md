# Keep Rolling

[Play on GitHub Pages](https://alphapolygon.github.io/skate/) · [Leaderboard setup and privacy](CLOUDFLARE.md)

Race four downhill tracks as Pip or Kit. Change riders on the title screen with the arrows, A/D or the D-pad. Both have identical handling. Each page load starts with device time and clear skies. Select the title-screen clock or **Settings → Time & weather** to preview the lighting and hold it at a specific minute for this session. Choose **Device time** to follow the clock again. The sky, shadows and automatic headlamp follow your selection. The fictional valley has sunrise at 05:45 and sunset at 19:30 local time. No location access is needed. The replay uses the time and weather recorded during the run.

Choose **Clear**, **Overcast**, **Foggy** or **Rain** in the same preview. You can also change the weather while paused. Fog and rain switch on driving lights. Rain darkens the asphalt, brings out reflections in low spots and throws spray behind nearby vehicles. Each wheel throws a fine trail on damp asphalt and a wider splash through deep puddles at speed. Replays reconstruct the spray from the recorded line, including in slow motion. Covered roads stay drier. Beads on the lens slide down at low speed and sweep outward as you accelerate. Reduced motion keeps the wet surface and audio but hides moving drops and spray. Brake a little earlier in rain. Turns run wider at speed, especially through reflective puddles. Even in clear weather, a few deep patches hold water. Grip returns gradually as you leave them. All weather presets share the same leaderboards.

## Play

Run `npm start` with Node.js 22+ and open http://127.0.0.1:5173/skate/ in a WebGL 2 browser. Run `npm test` to check handling, timing and scoring. The game is a static site with relative paths. GitHub Pages can serve the root of `main` directly. No build, package installation or external assets are needed.

| Action | Keyboard | Gamepad |
|---|---|---|
| Choose track from the title screen | T | X |
| Switch Time trial / Rush | Q | RB |
| Open personal ghost / toggle during a run | G | LB |
| Rush boost | Left Shift | RB |
| Lean | A / D or ← / → | Left stick or D-pad |
| Tuck | W or ↑ | RT |
| Drag | S or ↓ | LT |
| Wave | Space | A |
| Cycle helmet, low chase and high chase cameras | C | X |
| Restart run | R | Y |
| Pause | Esc | Start |
| Pause or resume replay | Space | Y |
| Cycle replay cameras | C | X |
| Replay at 1×, ½×, ¼× or 2× | V | RB |
| Jump to next replay highlight | J | LB |
| Seek three seconds | ← / → | D-pad |
| Skip replay | Esc | A or B |

During a replay, scrub the timeline to review a turn. Cyan diamonds mark near misses and truck slides. Orange diamonds mark crashes. **Highlight** jumps to the approach. Trackside mixes aerial passes with roadside telephoto shots and eases down to 0.4× for the first part of a crash. Choosing a rate with V or enabling Reduced motion turns off automatic slow motion. Recorded times are unchanged. Replay cameras start at trackside and cycle through the helmet and two chase views without changing your riding camera.

Trackside keeps the rider in focus as the background softens. Roadside cameras pan with the board and hold a single angle through overtakes. The controls fade away during playback. Move the mouse to bring them back, or press **H** or tap the picture to toggle them manually, even while paused.

## Rush

Choose **Rush** to bank speed for the next straight. Tap boost to spend one of three cells and reach up to 149 km/h. A clean close pass earns a cell, a slide under a truck earns one and a half, and chaining passes within five seconds adds a bonus. Dragging into a tight corner at speed also builds charge. Braking cuts a burst and crashing empties the meter. Both modes unlock tracks and keep separate times.

## Lighting and tracks

The Mill Road crosses a timber bridge. Copper Ridge crosses a steel arch. Frostline Pass has drifting snow and an avalanche shelter. Black Hollow has a lit tunnel and fireflies at night. Road studs and chevrons reflect the moving headlamp. Reduced motion also turns off airborne particles, the boost lens effects and camera roll.

## Personal ghost

Each course and mode stores the fastest recorded finish of up to five minutes on this device. Choose **Ghost** to watch the original rider and traffic or race their cyan outline against the current course traffic. Negative gaps mean you are ahead. The ghost fades near you and has no collision shape. Older times without recordings stay on the leaderboard.

## Leaderboards

On GitHub Pages, choose **Post run** after finishing to submit a leaderboard name (1–10 letters, A–Z) and a verified replay. **World**, **Country** and **Device** each have weekly and all-time boards for fastest descents and most near misses. Posting is optional. [Score service and privacy details](CLOUDFLARE.md).

## Tracks

Open **Tracks** on the title screen. Each preview traces the course from left to right with the three split gates marked. Lateral distances are exaggerated to make the bends readable. Finishing a course for the first time unlocks the next one, even if you crash. Your time is saved before the replay starts. The results screen lets you start a newly unlocked course immediately. Existing Mill Road times count for the first unlock.

| Track | Distance | Drop | Bends | Main challenge |
|---|---:|---:|---:|---|
| The Mill Road | 1.72 km | 407 m | 19 | The 131° left at the Elbow |
| Copper Ridge | 1.65 km | 408 m | 22 | Short braking zones between rock cuts |
| Frostline Pass | 1.74 km | 447 m | 22 | Linked switchbacks up to 149° |
| Black Hollow | 1.76 km | 461 m | 25 | Rapid direction changes and a 155° hairpin |

Mill Creek’s covered timber bridge, Copper Ridge’s steel viaduct, the open-sided avalanche gallery on Frostline Pass and Black Hollow’s Raven Tunnel all follow the original road surface. The tunnel switches on the rider’s light even in daylight. Wind and wheels echo under cover, and approaching cars pan to their side of the road.

Tuck on straights for top speed. Ease off before tight turns, drag to brake and lean in early. Holding tuck through a hairpin can carry you off the road even at full lean. Drag overrides tuck.

In rain, listen for a stereo patter above the hiss of the wheels. Braking and deeper water make the hiss louder. Passing under a roof muffles the rain, and crossing a leftover puddle can splash even after the skies clear.

During hard turns and braking, planted shoes and slide gloves leave faint streaks on the asphalt. Keeping a glove pressed down at speed for about a third of a second can strike sparks from its steel palm puck. The steel pucks rasp against the road and the soles make a lower scuff. Speed, braking and lean change the sound on each side. Replays reconstruct the marks and sparks when you scrub backward. Scraping audio follows playback speed and fades out while you scrub. Reduced motion keeps the marks and disables sparks.

Each track has a fixed pattern of 18 moving vehicles. The order, lanes, starting positions, speeds and directions repeat in Time Trial and Rush. Your pace affects where you meet each vehicle. Your replay uses the same traffic as your run. Pass SUVs on the open side. Four lifted trucks have room between the wheels for a tucked rider. Stay lined up and hold tuck until your helmet clears the far end, or ride around the truck. A close pass triggers a directional rush of air and a brief camera effect. Reduced motion disables the camera effect. The results count near misses and trucks cleared underneath. The race display has no driving instructions or turn warnings.

Brush the verge and you'll scrub speed. Leave the road at speed or with a hard sideways slide and the rider tumbles off the board. Traffic keeps moving during the tumble. You recover after 2.35 seconds on the open side of any nearby vehicle. The clock keeps running throughout.

Slide a thumb between the steering arrows to ease into a turn while your other thumb controls speed. Compatible gamepads provide short pulses for boosts, truck slides, passes and crashes. Turn controller vibration off in Settings. Reduced motion also disables vibration.

Settings → Graphics cycles through Low, Medium, High and Ultra. Low caps resolution and skips ambient occlusion and camera motion blur. Medium adds contact shading and directional blur. High and Ultra sample reflected colour from nearby surfaces and capture scenery in the visor, vehicle paint and glass, with denser shading and higher resolution on Ultra. Touch devices default to Medium and desktops to High. Reduced motion keeps the foliage still and disables camera smear and skew.

On touch devices, Medium targets 60 fps during a run. It starts at the usual resolution and adjusts the 3D view in small steps if frame times stay high. The minimum scale is 72% per axis. The interface stays at the screen resolution. Low and Medium use a 1536-pixel sun shadow map over the same distance, simpler foliage meshes and less distant gravel and wheel detail.

The helmet view follows your lean. Cycle views during a descent or choose a camera in Settings. In daylight the camera adjusts quickly to the road. Bright sky can briefly wash out as you emerge from the trees or a tunnel, with a soft glow around the skyline. Reduced motion keeps the horizon steady and disables automatic exposure changes. Settings also include remappable keys, toggle controls for tuck and drag.

Every track has three cumulative splits and a separate local top ten. The comparison uses the best time for your selected track. Records and unlocks stay in this browser and are lost if site data is cleared. When storage is unavailable they last only until reload.

Each finish starts an automatic replay with roadside, tracking and chase cameras. Choose **Skip to results** to see your peak speed, splits and rank. Select **Watch replay** for another viewing. The current run stays available through the results screen. The fastest recorded run is also saved for Ghost. Reduced motion uses a steady chase camera in replay.

## Release checks

1. Run `node --test` with Node.js 22.13 or later. The score tests use the built-in SQLite module.
2. Start a Time Trial with a fresh browser profile. Finish The Mill Road, check the unlock and switch to Rush. The unlock carries across modes. Times and ghosts stay separate.
3. In Rush, spend the starting charge, build another by clearing a truck and try braking while boosted. Check that the time keeps running through a crash.
4. In the automatic replay, jump to a highlight, change cameras, scrub backward over the crash and slow it down. Check that the time on the results screen still matches the finish.
5. Reload, choose Ghost and race the saved line. Check that the pace gap responds and that the new traffic can pass through the ghost.
6. On Pages, check World and Country for each course and mode. Use the isolated Worker in [CLOUDFLARE.md](CLOUDFLARE.md) for test submissions.

## Project

- `src/tracks.js` defines headings, grades, gates and progression. `src/road.js` builds the active route. `src/ride.js` runs the fixed 120 Hz simulation, split timing and local rankings.
- `src/woods.js` and `src/grove.js` generate pine and broadleaf canopies, ground cover, bark and contact shading. Tree placement controls how much sky and reflected ground light reach the rider.
- `src/reflections.js` captures the nearby landscape on High and Ultra. Vehicle paint, glass, helmets and visors filter the reflection according to their finish.
- `src/sun.js` calculates the daily sun path. `src/optics.js` samples the directional shadow map along each view ray to scatter sunlight through gaps in the canopy. Its light meter adapts exposure and white balance to the scene. Reduced motion keeps the exposure steady.
- `src/woods.js` draws seasonal foliage textures at startup for the instanced trees, shrubs and grass.
- `src/weather.js` builds the HDR sky and the wet asphalt material. Reflections use the sky plus nearby objects visible in the frame. `src/water.js` shares the road's drainage map with riding physics, sound and score verification. The road receives soft shadows under the board, planted gloves and soles, and separate light pools from headlamps and tail lamps.
- `src/optics.js` estimates contact shading from the depth buffer, samples sunlight through the tree shadows and checks how much of the sun is visible to the lens. One moving spotlight follows the nearest car at night.
- `src/apparel.js` generates cloth textures, creased sleeves, denim and shoes. `src/helmet.js` models the shell and smoked visor.
- `src/hill.js`, `src/landmarks.js`, `src/rider.js` and `src/view.js` generate and render the course and riders.
- `src/aperture.js` renders depth of field and panning blur for Trackside replays.
- `src/replay.js` records poses at 30 Hz and at race events, interpolates them and chooses camera positions.
- `src/slides.js` reconstructs skid marks and sparks from the rider’s hand and foot positions.
- `src/drift.js` animates leaves, insects, flocks and precipitation from the recording clock. `src/motion.js` draws debris and short, ground-level traces of dust that respond to speed, lean and braking. `src/lens.js` traces wet-road reflections against scene depth and applies height-dependent atmospheric haze, bloom, exposure and lens effects before drawing the HUD.
- `src/traffic.js` schedules traffic and tracks near misses. `src/vehicles.js` models the vehicles and rotating wheels.
- `src/pose.js` shares the rider's joint positions, road alignment and vehicle dimensions with `src/contact.js`. Collision checks use the moving limbs, helmet, torso and board wheels against individual tyres and panels.
- `src/crash.js` simulates the tumbling rider with distance constraints and ground contacts.
- `src/main.js` handles presentation and storage. `src/input.js` handles touch and controller feedback. `src/transport.js` handles playback controls. `src/drops.js` refracts the scene through lens droplets. `src/audio.js` mixes rain, wet and dry wheels, wind, traffic and impact sounds. `src/scrape.js` synthesizes the steel and rubber contact sounds.
- `vendor/` includes Three.js r180 (MIT) and Latin subsets of Anton, Barlow and Barlow Condensed (SIL Open Font License). License texts are included.

The design document and music video were references only. No video, soundtrack or source frames are bundled.

For a new Pages release, update the matching version strings in `index.html` for CSS, the entry script and module imports. This keeps older cached scripts from loading against a new interface.
