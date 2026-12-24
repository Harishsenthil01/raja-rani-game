# How the pictures were drawn

These scripts draw the pictures in `mobile/assets/`. The app doesn't use this folder; it is only needed to change a drawing. They need [sharp](https://sharp.pixelplumbing.com) (`npm install sharp` in a folder of its own, called `<sharp>` below) and are run from here:

```bash
node ace/faces.mjs <sharp> ace/courts ../assets/ace      # the 52 cards, their back and the emblem
node ace/rooms.mjs <sharp> ../assets/ace                 # the felt and the wallpaper
node bingo/make.mjs <sharp> ../assets/bingo              # the desk, the crayon and the marker
```

The colours of the cards are at the top of `ace/suits.mjs`. `ace/courts/` holds the twelve court cards by Dmitry Fomin as they are on Wikimedia Commons (CC0). `ace/glyphs.json` holds the outlines of the letters on the cards, taken from the fonts by `ace/glyphs.py`.
