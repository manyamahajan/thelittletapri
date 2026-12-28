# The Little Tapri

A cutesy 3D Indian street-food stall game. You run a gol gappa tapri: customers walk up, tell you their order, and you build each one by hand.

## How to play

Customers walk up and order **gol gappas**, **dahi puri**, **sev puri**, **chai**, or a mix. Gol gappas are ₹5 each, sev puri ₹7, dahi puri ₹8 and chai ₹10. Everything is drag and drop (tapping works too).

**Puris**

1. Drag a **puri** out of the glass box. There are 3 plates, so you can have up to 3 on the go at once.
2. Grab the spoon in the **aloo + chana** tray and drop the filling onto the puri.
3. Finish it the way the customer asked:
   - **Gol gappa (pani puri):** pour in pani with the ladle from the **Namkeen**, **Masala** or **Sweet** matka.
   - **Dahi puri:** ladle on **dahi** from the dahi bowl.
   - **Sev puri:** sprinkle on **sev** from the sev bowl.
4. Drop it into the silver **dona** (paper bowl). A dona holds up to 3, and every order fits in one.
5. Once the dona matches the order, drag it onto the **customer** (or their speech bubble). They'll munch each gol gappa.

**Chai**

1. Drag a clay **kulhad** from the stack onto the **kettle**. It tips and pours.
2. Drag the full kulhad to the customer who ordered chai. They'll hold it and take little sips.

Each part of an order is ticked off in the customer's bubble as you deliver it. Gol gappas earn ₹5 each and chai ₹10, plus a tip for quick service once the whole order is done. Customers who wait too long huff off. Made a mess? **Toss all** clears the plates and the dona. Each evening runs from 5 PM to 9 PM, getting busier as it goes. Music and sound effects can be switched off separately from the top-left corner.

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
- `look.js`: shadows in the corners, glow, sunbeams with dust and colour grading (lowers its quality by itself on slow devices)
- `characters.js`: the chibi customers and their expressions
- `audio.js`: sound effects and the santoor + tabla background tune (all synthesised with WebAudio, no audio files)
- `util.js`: small shared helpers
- `vendor/`: three.js r170 plus its `RoundedBoxGeometry` and `RoomEnvironment` helpers
