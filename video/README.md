# The intro video (video/)

The video that shows new clients how to use the platform (DECISIONS.md, "Changes on 14 Dec 2026: how the intro video is made"). It is a **separate project**: its own tools (`package.json`), its own folder. The website never uses anything in here, and Cloudflare keeps building only the website.

How it works, in plain words:

1. **Screenshots.** A script builds the website, opens it in a hidden browser (Playwright: a tool that drives a browser by code) at computer size (1440 × 900, twice as sharp), and photographs each page the script (`GUION.md`) needs. The pages are the site's real code, but "the database" is a **fake** inside the script: the client "Lucía Andrade" and everything she sees are made up. It never connects to the real Supabase project, needs no password or key, and writes nothing anywhere except the pictures in `public/screens/`.
2. **Animation.** Remotion (a tool that makes videos from React code, like the website's) draws a browser window, shows the screenshots in it, zooms into the part being explained, highlights the exact element, moves a mouse pointer, and adds short Spanish labels and the subtitles.
3. **Rendering.** Remotion turns it into `out/intro.mp4`.

What's in the folder:

| Path | What it is |
|---|---|
| `GUION.md` | The script, word for word. The subtitles are read from its "Voz:" lines, and each scene's placeholder length from its times. |
| `scripts/screenshots.ts` | Takes the screenshots (`npm run screenshots`). |
| `scripts/fake/` | The fake database (`supabase.ts`), the made-up data (`data.ts`), the placeholder pictures and PDFs (`pictures.ts`). |
| `public/screens/` | The screenshots (`.png`) and, next to each one, where its highlighted elements are (`.json`). They are committed, so making the video doesn't need the website. |
| `src/scenes.ts` | What each of the 10 scenes shows, step by step. |
| `src/` (the rest) | The video's code: the window, the camera, subtitles, timing. |
| `public/voz/` | Your voice recordings (not in git, see below). |
| `out/` | The finished video and test pictures (not in git). |

## 1. Install (once)

You need Node.js 22, the same as for the website. In a terminal (PowerShell) on your PC:

```bash
git pull
```

```bash
cd video
```

```bash
npm install
```

```bash
npx playwright install chromium
```

The last command downloads the hidden browser for the screenshots (once). Remotion downloads its own browser the first time it renders (also once).

To take new screenshots you also need the website's own tools, installed in the main folder (not in `video/`): run `npm install` there once, as usual.

## 2. Take the screenshots (only when the site changed)

Inside `video/`:

```bash
npm run screenshots
```

It builds the website into `video/.site/` (with the fake database address), opens each page and saves the pictures in `public/screens/`. It takes about a minute. If a page changed so much that an element the video highlights can't be found, it stops and says which one: tell Claude Code.

After it, check the pictures, then commit them (`public/screens/`), so the video always matches.

## 3. Look at the video (Remotion Studio)

```bash
npm run studio
```

It opens the Studio in your browser (http://localhost:3000). Choose "Intro" on the left and press play. You can jump to any moment, and each scene is listed by name. Changes to `GUION.md` or `src/` show up right away.

To check single pictures without the Studio:

```bash
npm run stills
```

One picture per scene in `out/stills/`. Or particular moments (30 frames = 1 second), for example the 2nd and the 80th second:

```bash
npm run stills -- 60 2400
```

## 4. Make the video

```bash
npm run render
```

It writes `out/intro.mp4`: 1920 × 1080, H.264, about 1.5 Mbit/s for the picture and 128 kbit/s for the sound (about 37 MB for 3 minutes, under the 50 MB limit for news videos). It takes a few minutes.

## 5. The voice (part 2)

Put one recording per scene in `video/public/voz/`, named by the scene's number with two digits:

```
video/public/voz/escena-01.m4a
video/public/voz/escena-02.m4a
...
video/public/voz/escena-10.m4a
```

`.m4a`, `.mp3` and `.wav` all work. When a scene has its file, the scene lasts exactly as long as the recording (plus a short pause), and the animation stretches to fit; a scene without a file keeps the time `GUION.md` gives it. Nothing else needs changing: open the Studio or render again.

**Voice files are never committed**: `video/public/voz/` is in `.gitignore`, because the repository is public. Keep your own copy of the recordings. Clean them first in Audacity (noise reduction, loudness about −16 LUFS), as decided.

For now the subtitles are spread over each scene by the length of their lines. In part 2, Whisper (run on your PC) gives the time of each word; the place where that timing goes is `timeCues` in `src/subtitles.ts`. The words themselves always come from `GUION.md`.

## Changing things

- **A sentence of the voice or subtitles:** change it in `GUION.md` ("Voz:" line). Keep the scene headings as they are (`## Escena N · Title (0:12–0:27)`): the code reads them.
- **What a scene shows** (zoom, highlight, label, pointer, when): `src/scenes.ts`. Each step's `at` is a share of the scene (0.5 = halfway).
- **The made-up data** (posts, chat messages, documents): `scripts/fake/data.ts`, then `npm run screenshots`.
- **Colours:** `src/theme.ts`, copied from the home page's `--home-…` tokens in `src/pages/Home.module.css`.

## Remotion's licence

Remotion is free for organizations of up to 3 people, freelancers included (its "Free License"). MNL is 2 people, Ivan included, so it is free (DECISIONS.md, 14 Dec 2026). If MNL grows to 4 or more people while the video is still being changed, it needs a paid "Company License" seat ($25 per month per seat in December 2026). Rendering here sends no licence or usage data: no licence key is set.

## Good to know

- Nothing is uploaded anywhere, and there are no analytics. The only internet use is downloading the tools: `npm install`, the two browsers, and Remotion Studio's check for a newer version.
- The pinned versions: Remotion 4.0.549 and Playwright 1.63.0 (exact versions in `package.json`, all of them in `package-lock.json`). Update all the `remotion`/`@remotion/...` packages together, to the same version.
- The "opened PDF" picture of scene 7 is drawn by the script (a grey viewer with the PDF's page), because the hidden browser can't show its own PDF viewer.
