# The Little Tapri

A cutesy 3D Indian street-food stall game. You run a gol gappa tapri: customers walk up, tell you their order, and you build each one by hand.

## How to play

1. Tap the **puri box** to pick a gol gappa.
2. Tap the **aloo + chana** tray to stuff it.
3. Dip it in **Namkeen**, **Masala** or **Sweet** pani, whichever the customer asked for.
4. Drop it into the **paper bowl** (dona).
5. Once the bowl matches the order, tap the **customer** (or their speech bubble) to serve.

Correct orders earn ₹5 per gol gappa plus a tip for quick service. Customers who wait too long walk away. Made a mistake? Use **Toss bowl**. Each evening runs from 5 PM to 9 PM.

## Running it

It's a static site, but ES modules need to be served over HTTP (opening `index.html` straight from disk won't work):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. three.js is in `vendor/`, so the game works offline (only the Baloo 2 font comes from Google Fonts, with a fallback).

## Files

- `index.html`: page structure, title screen, HUD and end-of-day screen
- `style.css`: UI styling
- `game.js`: 3D scene, customers, game logic and sound effects (WebAudio, no audio files)
- `vendor/`: three.js r170 and its `RoundedBoxGeometry` helper
