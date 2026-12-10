<a href="https://yanaifraimov.itch.io/hansen-bell"><img src="docs/banner.png" alt="The Hansen Bell" width="100%"></a>

# The Hansen Bell

**[▶ Play it on itch.io](https://yanaifraimov.itch.io/hansen-bell)** (browser, desktop and mobile)

Jerusalem, 1900. One asylum, one night, three endings. A gothic visual novel set in Hansen House, the former leper asylum.

Static web game: no build step, runs on GitHub Pages / Vercel / any static host.

```
index.html            the game
editor.html           live editor (panels, text, layout, fonts, animations, music) with live preview
data/game.json        ALL game content (scenes, panels, lines, choices, flags, audio, fonts, settings)
engine/               engine.js · audio.js · data.js (load/save/live sync) · config.js · style.css
assets/bg|panels|chars|audio
tools/mangafy.html    photo → grayscale screentone + amber/blue grade (manga backgrounds)
tools/gen-placeholder-bgs.mjs   regenerates the placeholder SVG backgrounds
supabase/schema.sql   optional live backend
```

## itch.io build

```
./tools/build-itch.sh        # -> dist/the-hansen-bell-itch.zip
```
**Music:** the original Hansen Bell OST (`assets/music-hansen-bell-ost.mp3`), plus two Vampire Knight soundtrack pieces (`assets/music-maria-kurenai.m4a`, `assets/music-still-doll.m4a`). Those are licensed material: a public build distributes them, so only publish them if you hold the rights. The music box, bell, heartbeat and drip are synthesized in the browser.

Upload as HTML, tick "This file will be played in the browser". Embed options: viewport 540 × 810, enable the fullscreen button, "Mobile friendly" on, orientation Portrait.

## Run locally

```
python3 -m http.server 8000      # then open http://localhost:8000/editor.html
```

`index.html?dev=1` shows a dev overlay (jump to any panel, toggle flags, ←/→ panels, R restart).
`index.html?scene=s7_cistern&panel=0` starts at a specific panel.

## Editing

Open `editor.html`. Every change shows up instantly in the preview on the right (and in any game tab open in the same browser). Then persist it one of three ways:

| Button | What it does | Setup |
|---|---|---|
| **Commit to GitHub** | Commits `data/game.json` to the repo; "Upload" buttons commit files into `assets/` | Fine-grained PAT: *Repository access → only The-Hansen-Bell*, *Contents: Read and write*. Pasted once, kept in that browser's localStorage. |
| **Save live (Supabase)** | Writes to Supabase; every open copy of the game hot-reloads in real time; uploads go to Storage | Run `supabase/schema.sql`, fill `engine/config.js` (URL + publishable key), create an editor user, disable sign-ups |
| **Download game.json** | Save the file and commit it yourself | none |

The editor keeps an unsaved draft in localStorage and offers to restore it.

## Data model (data/game.json)

- **scene**: `title, setting, note, music {track, fade, volume}, onEnter {set:{flag:val}}, panels[], next`
- **panel**: `id, layout (full|tall|wide|inset), bg, image, imageFit, cg (full-screen takeover), fit, view {x,y,w,h} (% of the CG, for page scroll beats), black, auto (seconds, timed beat), fx, anim {in, duration, kenburns}, filter {tint, screentone, warp}, music, sfx, lines[], choices[], if, goto, branch[]`
- **fx** (one per scene): `"flicker"`, `"cold-flicker"`, `{"type":"push","scale":1.05,"duration":8}`, `{"type":"glow","x":57,"y":55,"r":16,"delay":1.5}`, `"punch"` (scale punch + white flash), `"strands"`; an array combines them
- **setting**: `bg, focus, tint, sky {texture, mask, height, speed}, stars, glow, dust {x,y,w,h,count}, mist, ambient, variants {night: {...}}`. `meta.variants` picks the world variant (default: `night` after `truth_found`); a scene can force one with `variant`.
- **character**: `portrait {side, height}` (none = name-only dialog), `defaultPose, thoughtPose, poseChapters {pose: [chapterIds]}, variants {night: {pose: pose}}, sprites {pose: url}`. Scene/chapter `poses {who: pose}` set defaults; a line's `pose` overrides.
- **line**: `speaker, style, text, pose, portrait, position, speed, sfx, css`
- **choice**: `label, set {flag:val}, goto, if`
- **goto**: `panelId` · `scene:sceneId` · `end:endingId` · `@next` · blank = next panel. Panels whose `if` fails are skipped.
- **anim.in**: fade, slide-up/down/left/right, zoom-in/out, shake, flicker, none
- **audio**: `{url, loop, volume, warp}`. `warp: true` plays the track slightly wrong (detuned, wobbling); with an empty url it warps `lullaby`.
- **styles**: named text styles (font, size, color, box dark|bubble|paper|none, italic, align). **fonts**: key → `{family, url}` (Google Fonts CSS URL).

## Backgrounds

`assets/bg/*.svg` are generated placeholders in the night palette (teal sky, amber arches, one cold window). To make the real ones: open `tools/mangafy.html`, drop a Hansen House photo, pick the grade (night / amber / blue / dawn), download, then set it as the setting's `bg` in the editor.
