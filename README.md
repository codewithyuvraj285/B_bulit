# B Bullet

A phone-camera AR shooter: objects in view get a health bar. Drain it to earn points.

## Host on GitHub Pages
1. Create a new **public** repository.
2. Use **Add file → Upload files** to upload every file to the root, then commit.
3. Open **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
4. After 1-2 minutes open `https://<username>.github.io/<repo>/` on your phone and **Allow** the camera.

## How to play
- Hold the phone in landscape. FIRE is on both sides; WEAPON and RELOAD are on the left, SCOPE (sniper) on the right.
- People, animals, vehicles, bottles, chairs, phones and similar objects get a health bar automatically.
- For anything else, hold the crosshair on it for about a second until the ring fills.
- Points: person 100, animal 150, vehicle 120, known object 80, locked object 60. Critical +50. Chain kills for up to ×5.
- An eliminated target can be shot again after 12 seconds.

## Credits
Detection uses Google MediaPipe (loaded from jsDelivr and Google storage), so internet is required. Camera video is processed on the phone.

Gun models by [DJMaesen](https://sketchfab.com/bumstrum), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/):
- [FPS animated SMG](https://sketchfab.com/3d-models/fps-animated-smg-ea3dad7478624495a5a46f40127b0579)
- [Sniper animated](https://sketchfab.com/3d-models/sniper-animated-eae1ba5b43ae4bc89b0647fb5d8a2d27)
