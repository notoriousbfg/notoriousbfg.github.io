# The Cabin — credits and distribution notes

## Third-party models

- [“Rucksack”](https://sketchfab.com/3d-models/rucksack-ba8cd12090ce40ca8a649cf6d8cf8096) by **sudreyskr**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: transformed and placed in the station; its base-colour map was packed into the runtime atlas. The normal and metallic-roughness maps are unused.
- [“Goldfinch”](https://sketchfab.com/3d-models/goldfinch-d86004e6b1e34584b2656b28830610cd) by **The Watt Institution**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: mesh joined and simplified to 7,499 triangles, scaled for the drawer keepsake, and its colour texture resized and packed into the runtime atlas.
- [“Phone”](https://sketchfab.com/3d-models/phone-aa3292e2e71c45e5a7f7b097ff0c7426) by **GokouFG**, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: scaled to 70%, given a red tint, and its base-colour map exported as assets/phone.png.

## Fonts

The font software is not included in this export; the fonts were rendered into textures.

- **Schoolbell** — copyright 2010 **Font Diner, Inc.** Schoolbell is a trademark of Font Diner, Inc. Licensed under [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). Used for the glowing crossbeam inscription. [Google Fonts](https://fonts.google.com/specimen/Schoolbell).
- **Finger Paint** — copyright 2011 **Ralph du Carrois**, with Reserved Font Name “Finger Paint”. Licensed under [SIL Open Font License 1.1](https://scripts.sil.org/OFL). Used for handwriting, notes and photograph captions. [Google Fonts](https://fonts.google.com/specimen/Finger+Paint).
- **Aboreto** — copyright 2022 **The Aboreto Project Authors**. Licensed under [SIL Open Font License 1.1](https://scripts.sil.org/OFL). Used for the corkboard’s “MESSAGES” label. [Google Fonts](https://fonts.google.com/specimen/Aboreto) · [Project source](https://github.com/domija/Aboreto).

## Code

The starling flocking implementation was informed by [techcentaur/Starling-Simulation](https://github.com/techcentaur/Starling-Simulation), copyright 2018 **Ankit Solanki**, and adapted for this game’s sky pass. Its MIT notice is reproduced below.

### MIT License

Copyright (c) 2018 Ankit Solanki

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Export scope

This directory contains only the game’s runtime HTML, JavaScript and assets, plus this file. Private source scripts, notes, concept-art sources and Git history are not included.
