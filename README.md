# Mystery World 🌍 — Public Beta

> **Public Beta Version 2.4.1.** The game is playable, but you may encounter bugs. Your feedback will be very helpful.

Mystery World is geography in game form: guess countries, capitals, flags, cities, and places using clues. It is a standalone offline game (HTML/PWA): no server, registration, ads, subscriptions, or paid features.

**Play:** `GAME-LINK` ← *Replace this after enabling GitHub Pages. Usually: `https://tabigat-studio.github.io/mystery-world/`*

## Features

- 195 countries, photos of places, flags, and an interactive world map
- 5 difficulty levels, daily mystery, and daily tasks
- Game modes: Classic (country, city, riddles), Expedition, Traveler's Passport, Guess the Flag, World Capitals, Guess the Region, and Around the World
- New in versions 2.3–2.4: Geographic Detective, Last Chance, Mistake Training, Country Chains, and Custom Challenges (create and share using files)
- 25 original melodies (generated directly in the game; no third-party music), button sounds, and answer sounds
- Tabígat Studio intro screen (can be disabled), themes, large text, and high contrast
- Languages: Russian, German, English, Italian, and French — switch without reloading
- Export your progress to a file and restore it from a file

## Devices

Modern browsers on phones, tablets, and computers (Chrome, Safari, Firefox, Edge). The game is adapted for mobile screens; on iPhone and Android, you can add it to your home screen. Device compatibility has not yet been fully tested (see “Known Limitations”).

## How to Launch

1. Open the game using the link above.
2. **iPhone (Safari):** Share → Add to Home Screen. **Android (Chrome):** Menu ⋮ → Install App / Add to Home Screen. **Computer (Chrome/Edge):** Use the install icon in the address bar.
3. Alternatively, open `index.html` from this repository locally. The game will run, but offline caching will not work (Service Workers require HTTPS or localhost).

## Offline Mode

After the first visit over HTTPS, the game is cached and can be opened without an internet connection. Flags, the map, and text are built in. Photos are loaded from Wikipedia; without internet access, only previously viewed photos will be available. Progress is stored **only on your device** (IndexedDB). Clearing site data will delete it — before doing so, save a backup in **Settings → Progress**.

## Instructions for Beta Testers

Please go through the list and report anything that does not work:

1. Open the game on both a phone and a computer. Does the intro screen appear? Does “Skip” work?
2. Play one round in several modes and complete an Expedition stage.
3. Close the tab and reopen it — are your points and unlocked countries still saved?
4. Turn on the music, switch tracks, adjust the volume, and check the sounds in Settings.
5. Switch between all 5 languages. Are there any untranslated or cut-off texts?
6. Turn off the internet and open the game — does it launch?
7. Try “Share Result” and the progress backup feature.

## Report a Bug or Suggest an Idea

Open **Issues** in this repository and include: your device and OS version, browser, game language, what you were doing, what you expected, and what happened (a screenshot is welcome).

Other contact: `DEVELOPER-CONTACT` ← *Add a contact if you wish.*

## Known Limitations of the Beta

- Testing was performed in an automated Chromium browser; testing on real iPhones, Android devices, and Safari has not yet been completed.
- German, Italian, and French translations were prepared without review by native speakers. Feedback is welcome.
- The music was generated programmatically and has not been evaluated by human listeners.
- Disputed territories and borders are shown schematically and do not express a political position.

## Sources and Licenses

- Map — [Natural Earth](https://www.naturalearthdata.com/) (public domain) via world-atlas
- Flags — [flag-icons](https://github.com/lipis/flag-icons) (MIT)
- Country data — [world-countries](https://github.com/mledoze/countries) (ODbL)
- Photos — Wikipedia/Wikimedia Commons; each photo in the game includes a link to its author and license
- Music and sounds — original, synthesized in the browser
- Tabígat Studio and Mystery World logos — project author's materials

License: **No LICENSE file has been added** — the rights to the code and design belong to the author until a license is selected.

© Tabígat Studio
