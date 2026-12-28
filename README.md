# RepCheck

A free workout coach that runs in your phone's browser. It calls out every set, times your rest, and writes down your weight and reps when you say them.

- The site is the `docs/` folder, served as is. There is no server and no account.
- Workouts and logs are stored on your own phone.
- Speech recognition runs on the phone.

## Working on it

- `npm run serve` opens a local copy at http://127.0.0.1:8080/repcheck/
- `npm test` runs the logic tests; `npm run test:e2e` runs the app in Chromium, including real speech recognition
- Run `npm run build` after changing anything in `docs/`, so phones pick up the new version
- `tools/make_voice.py` records the coach. Run it again after adding exercises or phrases.
