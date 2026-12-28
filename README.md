# RepCheck

A free workout coach that runs in your phone's browser. It calls out every set, times your rest, and writes down your weight and reps when you say them. It also keeps a food log, with a cooking mode that listens for ingredient weights while you cook.

- The site is the `docs/` folder, served as is. There is no server and no account.
- Workouts and logs are stored on your own phone.
- Speech recognition runs on the phone.
- The food list is built from USDA FoodData Central. Scanned barcodes are looked up in Open Food Facts; nothing else leaves the phone.

## Working on it

- `npm run serve` opens a local copy at http://127.0.0.1:8080/repcheck/
- `npm test` runs the logic tests; `npm run test:e2e` runs the app in Chromium, including real speech recognition
- Run `npm run build` after changing anything in `docs/`, so phones pick up the new version
- `tools/make_voice.py` records the coach. Run it again after adding exercises or phrases.
- `tools/build_foods.py SR_FOLDER FNDDS_FOLDER` rebuilds `docs/data/foods.json` from the USDA CSV downloads. Everyday names are in `tools/common_foods.txt`.
