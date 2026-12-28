# Command center app (v2)

Averya's Command center as a home-screen app for iPhone: Home, Planner, Appointments,
Workouts and Kitchen (Recipes, Pantry, Grocery list), in purple, orange and turquoise.
The Money tab is turned off for now; its saved data is kept.
It is a web app that you add to your Home Screen from Safari. It opens full screen
from its own icon and works offline after the first visit.

## Files

| File | What it does |
|---|---|
| `index.html` | The app itself (same screens as the Claude page version) |
| `cc-store_v1.js` | Saves everything on the phone (IndexedDB, with a copy in localStorage) |
| `cc-planner_v2.js` | The Planner tab: a day timeline that shares data with the other tabs |
| `sw.js` | Keeps the app working offline; bump `VERSION` with each release |
| `manifest.webmanifest` | App name, colors and icons for the Home Screen |
| `icons/` | Home Screen icons |
| `README.md` | This file |

Your data file (`command-center-data_v1.json`) is kept separately and is **never**
put in this folder or online.

## Planner

- A week strip to pick a day, then the day as a timeline: each item has a start
  time, a length and a color, with the free time between items and a line for now.
- Items without a start time sit under **Anytime**.
- Types: **Task**, **Appointment** (saved to the Appointments tab), **Workout**
  (ticks itself off when you log a workout that day) and **Grocery run** (shows how
  much is on your grocery list and opens it).
- Repeats: every day, weekdays or every week, with **Skip this day**.
- Shared with the other tabs: appointments and reminders show on their day,
  workouts you log show as done, and Home shows what's left today.

## Get an update on your phone

Open the app from its Home Screen icon while you're online, then close it and open
it again. Your saved data stays.

## Where your data lives

- Only on the phone where you use the app. Nothing is sent to any server.
- Apple says Home Screen web apps keep their saved data; a backup still protects
  you if the phone is lost or replaced.
- **Home > Your data > Save** makes a backup file (save it to the Files app).
  **Load** reads a backup file back in.
- The iPad, Kenneth's phone and the Claude page version do not share this data.

## Install on your iPhone

1. Open the app's web address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open it from the new icon, go to **Home > Your data > Load** and pick
   `command-center-data_v1.json` (your Pantry, appointments and workout).

## Put it online (free, GitHub Pages)

1. Create a GitHub repository (public; GitHub Free only publishes Pages from public
   repositories). Only the app's code goes in it, none of your data.
2. Upload the files in this folder to the repository's main branch.
3. Settings > Pages > Deploy from branch > `main` / root. The address is
   `https://<username>.github.io/<repository>/`.

## Differences from the Claude page version

- **Reminders**: instead of saving to Google Calendar through Claude, the app makes
  an Add to Calendar file that opens in the iPhone Calendar app.
- **From calendar** import is removed (it needed the Google Calendar connection).
- **Scan a shelf / Scan a receipt** is hidden (photo reading needs Claude).
- Fonts and React load from Google Fonts and cdnjs the first time, then from the
  offline copy.

## Not tested yet

Built and checked on a computer without a browser: scripts parse, storage, backup
and the calendar file were tested in Node. It has not been opened on an iPhone yet.

## Change log

### v2 (2026-12-28)
- Added the Planner tab (`cc-planner_v2.js`): week strip, day timeline with free time
  and a now line, Anytime list, repeats, colors, tick-off, and links to
  Appointments, Workouts and the Kitchen grocery list.
- Turned off the Money tab for now (hidden; bills and budget data kept). Home's
  Bills tile is now Today's plan, and bills no longer show under Coming up.
- Editing an appointment keeps its Planner length and done mark.
- iPhone layout: bigger tap areas on the tab bar and fields, no double-tap zoom,
  sheets sized to the visible screen, smaller-phone and landscape adjustments.
- iPhone Duo: the 5.4-inch outer screen uses the phone layout; the 7.6-inch folding
  inner screen (open, or in split view) gets a wider layout: 4 Home tiles, two-column
  lists, Planner timeline with Anytime beside it, centered forms and a floating tab bar.
- Offline cache is now `cc-v2`.

### v1 (2026-12-27)
- First home-screen version, made from the Claude page version 1798289707-cf5b.
- Added on-device storage (`cc-store_v1.js`) in place of the Claude page's account storage.
- Added Home > Your data with backup Save and Load.
- Reminders now make an Add to Calendar (.ics) file with the place and an alert.
- Removed From calendar import; scanning hidden.
- Workout log messages now say "Saved on this phone".
- Added Home Screen icon, manifest and offline support (`sw.js`, cache `cc-v1`).
