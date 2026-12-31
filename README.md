# B Bullet

A phone-camera AR shooter: objects in view get a health bar. Drain it to earn points.

## Host on GitHub Pages
1. Create a new **public** repository.
2. Use **Add file → Upload files** to upload every file to the root, then commit.
3. Open **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
4. After 1-2 minutes open `https://<username>.github.io/<repo>/` on your phone and **Allow** the camera.

## How to play
- The game always opens in landscape; hold the phone sideways (top of the phone to your left). FIRE is on both sides; WEAPON and RELOAD are on the left, SCOPE (sniper) on the right.
- People, animals, vehicles, bottles, chairs, phones and similar objects get a health bar automatically.
- For anything else, hold the crosshair on it for about a second until the ring fills.
- Points: person 100, animal 150, vehicle 120, known object 80, locked object 60. Critical +50. Chain kills for up to ×5.
- An eliminated target can be shot again after 12 seconds.

## Display lock
Tap the lock button (top right) during play: the screen stays fullscreen, landscape and awake, the back button is held, and Sound / Camera buttons are disabled. Hold the button for one second to unlock. Calls, notifications and the home gesture cannot be blocked by a web page.

## Credits
Gun sounds are CC0 recordings, see `sounds/CREDITS.md`.
Guns are built in code with [Three.js](https://threejs.org) (MIT, see `vendor/THREE-LICENSE`). Detection uses Google MediaPipe (loaded from jsDelivr and Google storage), so internet is required. Camera video is processed on the phone.
