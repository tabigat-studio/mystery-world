# Mystery World 🌍 — Public Beta

🇷🇺 [Русская версия](README.ru.md)

> **Public beta, version 3.1.2.** The game works, but you may run into bugs. Your feedback helps a lot.

Mystery World is a geography game: guess countries, capitals, flags, cities and places from clues.
Solo modes work without an account and offline. With a free account you can play online with others. It is an HTML/PWA app with no ads, subscriptions or paid features.

**Play:** https://tabigat-studio.github.io/mystery-world/

## Features
- **Online (account needed):** rooms by code, matches with other players, friends and invitations, leaderboard, leagues, progress sync, messages to the administrator
- Play against AI
- **"Where is this street?"** — guess the country from a 360° panorama (free 360° panoramas from Wikimedia Commons; needs internet)
- 195 countries, photos of places, flags, an interactive world map
- 5 difficulty levels, a daily riddle, daily tasks
- Modes: classic (country, city, riddles), expedition, traveler's passport, "Guess the flag", "World capitals", "Guess the region", "Around the world"
- **New in 2.5: Route Challenge** — build routes across the world map through neighboring countries: shortest route, longest route, regional routes and your own custom routes (3 difficulty levels)
- New in 2.3–2.4: geographic detective, "Last chance", mistake training, country chains, custom challenges (create and share files)
- 30 original tunes (generated in the game itself, no third-party music), click and answer sounds
- Tabígat studio intro (can be turned off), themes including a new light theme, interface scale, large text and buttons, high contrast, hints/timer switches, outline map style
- Languages: Русский, Deutsch, English, Italiano, Français — switch without reloading
- Progress backup to a file and restore from a file

## Supported devices
Modern browsers on phones, tablets and computers (Chrome, Safari, Firefox, Edge). Adapted to phone screens; on iPhone and Android the game can be added to the home screen. Device support has not been fully verified yet (see "Known limitations").

## How to run
1. Open the link above in a browser.
2. **iPhone (Safari):** Share → Add to Home Screen. **Android (Chrome):** menu ⋮ → Install app / Add to Home screen. **Desktop (Chrome/Edge):** the install icon in the address bar.
3. Or open `index.html` from this repository locally — the game runs, but without the offline cache (a Service Worker needs HTTPS or localhost).

## Offline mode
After the first load over HTTPS the game is cached and opens without internet. Flags, the map and texts are built in. Photos are loaded from Wikipedia: offline you only see the ones already shown before. Online play and 360° panoramas need internet.
Without an account, progress is stored **only on your device** (IndexedDB). Clearing the site's data deletes it — save a backup first in "Settings → Progress". With an account you can save progress to the server and restore it.

## Instructions for beta testers
Go through the list and note what does not work:
1. Open the game on a phone and on a computer. Is the intro shown, does "Skip" work?
2. Play a round in several modes; complete an expedition stage.
3. Close the tab and open the game again — are your points and unlocked countries still there?
4. Turn on the music, switch tracks, change the volume; check the sound settings.
5. Switch through all 5 languages: any untranslated or cut-off text?
6. Turn off the internet and open the game — does it start?
7. Try "Share result" and the progress backup.

## Report a bug or suggest an idea
Write to the administrator from inside the game, or open the repository's **Issues** (https://github.com/tabigat-studio/mystery-world/issues) and include: device and OS version, browser, game language, what you did, what you expected and what happened (a screenshot is welcome). Issues are public: do not post passwords or personal data there.

## Known limitations of the beta
- Route Challenge: only land borders count as neighbors, plus a short list of 8 sea links (bridges, tunnels, narrow straits). Islands outside that list cannot be used in routes. The "Straight line" challenge is drawn on the game's flat map projection, and very small countries cannot be used as its start or end.
- "Draw a straight line": water is detected from the map polygons, so narrow straits (under about 1.8 map units, e.g. Gibraltar) are not counted as water, lakes are not in the map data (the Great Lakes count as land), and territories outside the list of 195 countries are treated as water. The line is straight on the flat map, not on a globe.
- Testing was done in an automated Chromium browser; real iPhone/Android and Safari have not been tested yet.
- German, Italian and French translations were prepared without review by native speakers. Corrections are welcome.
- The music is generated programmatically and has not been rated by people.
- Disputed territories and borders are shown schematically and do not express a political position.

## Sources and licenses
- Map — [Natural Earth](https://www.naturalearthdata.com/) (public domain) via world-atlas
- Flags — [flag-icons](https://github.com/lipis/flag-icons) (MIT)
- Country data — [world-countries](https://github.com/mledoze/countries) (ODbL)
- Photos — Wikipedia/Wikimedia Commons; every photo in the game links to its author and license
- Music and sounds — original, synthesized in the browser
- The Tabígat studio logo and the Mystery World logo belong to the project author

## License
The source code of Mystery World is released under the **MIT License**.
Copyright (c) 2026 Tabigat Studio. Full text: [LICENSE](LICENSE).

The MIT License does **not** apply to third-party material, which keeps its own terms: the map data, flags, country data and photos listed in "Sources and licenses" above, the 360° panoramas from Wikimedia Commons (each under its author's license), the NASA Blue Marble image used for the intro Earth, and Google Street View if it is enabled.
It also does not cover the music files in `music/` or the Tabigat Studio and Mystery World logos and icons.

© Tabígat studio
