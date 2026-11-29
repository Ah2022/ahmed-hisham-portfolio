# SMC website viewer

This is the maintained website adaptation of architectural-teardown. The original offline deliverable is unchanged.

From the workspace root:

1. `node scripts/build-web-assets.cjs` converts the five existing offline data scripts into bounded gzip group packets in teardown-web/assets.
2. `node scripts/verify-web-assets.cjs` checks all positions, indices and picking metadata against the original package.
3. `node scripts/build-web.cjs` bundles this viewer into teardown-web.

For the Basement 5 walkthrough, run `node scripts/build-basement.cjs <detailed-packet-directory>` with the original 3DView packets, then `node scripts/build-walk-nav.cjs` and `node scripts/test-walk-nav.mjs`. The maintained site stores the resulting floor packets in client/public/interactive/smc/assets. The navigation grid samples the parking finish at −22.75 m and checks obstacles at pedestrian height. The route visits twelve viewpoints across the connected parking floor.

Play tour begins with a 16-second cutaway across the full level and continues into the guided parking walk. Walk inside opens the same level in free-walk mode. Visitors can pause, jump to a viewpoint, switch to the whole-floor cutaway, or return to orbit.
Serve teardown-web over HTTP; this version uses fetch and does not support opening directly from file://. The original teardown-out/dist viewer remains the offline version.

The initial overview excludes Frames, Other and Equipment building categories and loads the dedicated structure. Optional full detail restores these categories without changing their geometry. Other disciplines load on selection. Orbit uses 3DView2. The reconstructed curtain wall and podium follow the tower floor plates and the project rendering. Both basement controls load a local architectural section of the detailed 3DView export.

The portfolio integration lives in portfolio-integration-study/.sites-checkout/.sites-checkout. Its SMCInteractiveModel component mounts the iframe only after launch and removes it on close. The public assets are in client/public/interactive/smc; editable viewer source is also retained under source-assets/smc-viewer.

The one-time scripts/prepare-web-source.py was used to derive the initial web source. Do not rerun it over this maintained source: subsequent responsive and loading fixes live here.
