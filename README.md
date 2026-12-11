# The Little Tapri

A cutesy 3D Indian street-food stall game. You run a gol gappa tapri: customers walk up, tell you their order, and you build each one by hand.

## How to play

Everything is drag and drop (tapping works too):

1. Drag a **puri** out of the glass box.
2. Drop it on the **aloo + chana** tray to stuff it.
3. Dunk it in the **Namkeen**, **Masala** or **Sweet** pani matka the customer asked for.
4. Drop it into the silver **dona** (paper bowl).
5. Once the dona matches the order, drag it onto the **customer** (or their speech bubble). They'll munch each gol gappa, throw hearts and pay up.

Correct orders earn ₹5 per gol gappa plus a tip for quick service. Customers who wait too long huff off. Made a mistake? Use **Toss bowl**. Each evening runs from 5 PM to 9 PM. Music and sound effects can be switched off separately from the top bar.

## Running it

It's a static site, but ES modules need to be served over HTTP (opening `index.html` straight from disk won't work):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. three.js is in `vendor/`, so the game works offline (only the Baloo 2 font comes from Google Fonts, with a fallback).

## Files

- `index.html`: page structure, title screen, HUD and end-of-day screen
- `style.css`: UI styling
- `game.js`: 3D scene, stall, drag and drop, game logic and animations
- `characters.js`: the chibi customers and their expressions
- `audio.js`: sound effects and the santoor + tabla background tune (all synthesised with WebAudio, no audio files)
- `util.js`: small shared helpers
- `vendor/`: three.js r170 plus its `RoundedBoxGeometry` and `RoomEnvironment` helpers
