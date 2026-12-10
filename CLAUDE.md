# CLAUDE.md — "The Hansen Bell" (working title)

Gothic visual novel. One asylum, one night, three endings. Short and dense: 3 chapters, ~15-20 min per playthrough, built to be replayed.

## Project docs

These text files live in this project and are the source of truth for story and structure. Read them first; this file is the orientation map.

- part1-reference-hansen-house.txt: the historical reference (Hansen House facts) + sources
- part2-story-final-proposal.txt: the full story, characters, twist, branching, endings, visuals
- part3-scene-flow.txt: the 8 scenes, 3 dialog chapters, minimal settings
- part4-pandora-hearts-reference-study.txt: the PACE scene decode of Pandora Hearts ep.1 and the design principles taken from it
- reference-night-courtyard.mp4 (add it if not yet in the repo): the night video of the real courtyard. Match its lighting and sky for every background.

## Setting

Hansen House, Jerusalem, 1900. A real former leper asylum (built 1887 as "Jesus Hilfe", run by German deaconess nurses). Historical facts to respect: separate men's and women's wings, a prayer room, underground cisterns, high walls, a doctor who visited only once a week. Leprosy meant lifelong isolation; "discharged" was almost never true.

## Visual direction (from the reference night video of the real courtyard)

The whole game happens at night. Study the reference frames and keep this exact mood:

- Sky: deep blue-black with a teal cast, slow heavy clouds. Never pure black; the sky is a presence.
- Light: warm amber-gold light spills from arches, doorways and a few windows onto the stone. Most windows stay dark.
- Accent: one cold blue-white lit window per frame maximum. It reads as "wrong" and marks story-significant rooms.
- Stone: Jerusalem limestone, arches, weathered paving. The building is beautiful and sick at the same time.
- Figure: a lone small figure in the courtyard reads as loneliness, not horror. Horror comes from light and sound, not monsters on screen.
- Contrast rule: warm = false safety (Lorenz's spaces). Cold blue = truth and danger (the cellar, the cistern).

Backgrounds: the developer's own photos of Hansen House, converted to grayscale with manga screentone dots, color grading reapplied (amber/blue) so they read as manga backgrounds. Characters: clean lineart on top, Vampire Knight flavor — tall vertical panels, white nurse uniform vs black doctor's coat. The courtyard photo is the recurring stage frame; Endings 1 and 2 reuse it at the same camera angle.

## Characters

- Miriam (the player): young deaconess nurse. White head covering, long dark dress. Kind, curious, secretly keeps a sketchbook.
- Dr. Lorenz: the visiting doctor. Long black coat, gloves he never removes, signet ring of "the Order" that funds the asylum. Calm, elegant, terrifying when polite.
- Lev: a patient. Young, pale, bandaged hands, sleeves always down. Sits in the courtyard. Says things about his illness that don't add up.

## The truth (spoiler; the player may never learn it)

The leprosy is real, but the patients' blood keeps Lorenz young. He has been the visiting doctor since 1887. He truly cares for Miriam and truly harvests the others. Both are true at once. The evidence lives in the cistern: a patient register where "discharged" names appear again in a second column, in Lorenz's handwriting, dated decades apart.

## Structure

Settings (keep it minimal): Gate, Courtyard, Corridor, Doctor's room, + the Cistern (one secret room, entered at most once).

Scenes:
1. Gate (intro): Miriam arrives. Establishes 1900, walls, isolation. No choices.
2. Courtyard, morning-of-night: meets Lev. Small choice: sketch him / ask about his bandages.
3. Corridor, rounds: she hears a music box through the doctor's door. Choice: stop to listen / keep walking.
4. Doctor's room: Lorenz. Charming, polite, wrong. The music box plays its lullaby.
5. Courtyard, dusk: Lev warns her: "don't follow the bell." Choice: press him / let it go.
6. Corridor, night: the bell rings. THE decision point: follow the bell / go to the cellar door / go back to bed (locks Ending 1).
7. Cistern (only if she investigates): the patient register. The truth. Cold blue light.
8. Courtyard, center: the finale.

Chapters:
- Ch 1 "Rounds": scenes 1-3. Meet everyone, the routine, Lev's first hints.
- Ch 2 "The Visit": scenes 4-5. The doctor's day, the music box, Lev's warning.
- Ch 3 "The Bell": scenes 6-8. The night, the choice, the truth, the ending.

Endings:
- Ending 1 (truth not found): courtyard center, Lorenz kisses and holds Miriam. Last panel: over his shoulder, the cellar door slightly open.
- Ending 2 (truth found, confront): same courtyard, same pose, same camera angle, twisted. He takes Lev's heart (or Miriam's, if the player shielded Lev). Mirrors Ending 1.
- Ending 3 (truth found, run): Miriam and Lev escape over the orchard wall at dawn. The only scene with daylight.

## State flags (suggested)

- `listened_music_box` (scene 3)
- `pressed_lev` (scene 5)
- `truth_found` (scene 7 entered)
- `shielded_lev` (Ending 2 variant)
- Ending select: `truth_found` + choice in scene 8.

## Audio direction

One motif: a music-box lullaby (the game's "Lacie"). Rules:
- Plays clean in warm/safe scenes.
- Warps and loops slightly when reality breaks (after the truth is found).
- The night bell is a single deep strike; silence after it.
- Emotional shifts happen through sound alone. No cutscenes needed.

## Design principles (from the Pandora Hearts ep.1 reference study)

1. One room transforms rather than changes: warm, then unsettling, through lighting, sound and slight distortion of objects.
2. One anchor object (the music box) is the story trigger, the in-world music, and the player's interaction at once.
3. Relationship twist, not plot twist: Lorenz knows Miriam in a way she doesn't understand; affection becomes threat in the same room.
4. Loop: each playthrough, the player understands another layer.
5. Sound carries the emotional shifts: the music box playing slightly wrong = reality breaking.
6. Physical proof at the end: something stays after the scene "ends" (the cellar door left open).

## Sources

- Hansen House story: https://hansen.co.il/en/story
- Wikipedia: https://en.wikipedia.org/wiki/Hansen_House_(Jerusalem)
- NLI blog (Jerusalem lepers): https://blog.nli.org.il/en/jerusalem-city-of-lepers
- Pandora Hearts ep.1 wiki: https://mochijun.fandom.com/wiki/Innocent_Calm_(Episode)
- Lacie (song): https://mochijun.fandom.com/wiki/Lacie_(Song)
- Pocket watch: https://mochijun.fandom.com/wiki/Jack_Vessalius%27_Pocket_Watch

## Tech

Engine: custom static web engine (no build step). See README.md. Build spec: hansen-bell-build-spec.txt (6 scenes + secret path, 3 choices, 3 endings).
- All content lives in `data/game.json` (generated once by tools/build_game_data.py; edit it in `editor.html` after that). Lines with `draft: true` are placeholder writing to replace.
- Flags: heardMusic (choice 1), levTrust (choice 2), truth (desk hotspot in the ward, or the secret path), night (palette swap in scene 5).
- Scenes: s1_facade, s2_corridor, s3_courtyard, s4_ward, s5_courtyard_late, s6_bell → (follow the bell) e1_embrace if truth is false (kept his word: records left closed) / e2_harvest if truth is true (opened the records he forbade); (go down) x1_cistern → x2_dawn. Endings: ending1, ending2, ending3.
- Cause and effect the player can follow: Chapter 2 opens on Lorenz reading his ledger of the 'discharged' and he forbids Miriam to open his records; opening them anyway (the desk) sets `truth`, which leads to the Harvest; scene 5 opens on Lev bleeding against the wall after 'the doctor's day'; Lev's warning in scene 5 says exactly where to go ("don't go toward it, go down, the cellar stairs on the left"); the small door on the facade is an optional clue that pays off at dawn. The final choice is a place in the corridor (doorway vs cellar stairs), found by hovering (touch: tap to see, tap again to go) with a soft shine every few seconds as the only clue. Every ending card says how you got there, then returns to the menu, which lists the endings found and a hint for the missing ones.
- No timers: `auto` on a panel is how long its animation needs; afterwards it waits for a click (▾). `explore: true` = the panel only moves on through its hotspots (clicking elsewhere makes them shine).
- Back arrow (top-left, also ← / Backspace): steps back one line at a time within the current chapter, restoring flags (so choices and clues can be redone). Hidden when there is nothing to go back to.
- `burst: 'black'|'white'` = a manga thought panel: completely still, only the text types, music silent (used before Lev's kiss and at the end of Ending I).
- Image transitions (`anim.in`): fade, blur, iris, door, wipe-down, wipe-up, wipe-right, dip (through black), cut. Some CGs are deliberately static (Lorenz reading, her tears, the faces after the rip).
- Assets: flat `assets/` with the spec names (sprites are transparent .png). Stand-ins to replace: bg-corridor-blue, bg-courtyard-dawn (color grades). Music box: cg-music-box-closed → cg-music-box (open) crossfade = the lid opening (scene 4 if heardMusic, and the secret path).
- Movie camera: each setting has `camera {move: push|pull|pan-left|pan-right|tilt-up|drift, dur}`; it runs on the scene clock so it never resets between panels. CGs stay still except directed push-ins. Music is always present (each scene names its track): the original Hansen Bell OST (menu, chapters 1–2, dawn), the in-world synth music box, and Vampire Knight OST where it serves the scene (Maria Kurenai's Theme: unease from Lorenz's crack through the bell, the cistern, after the rip; Still Doll: Ending I). Silence is used on purpose and briefly: the bell strike, the rip, her fright and his face after it, and the thought bursts. Bell, heartbeat, drip are synthesized.
- Sound design: `musicWarp` / view `warp` 0–3 bends the playing track (slower, detuned, muffled); `layer` = second channel (heartbeat); line/panel `silence` = the music falls away for N s; line `pause` = beat of silence before the words.
- Screen layout: panels with text keep a dialog band at the bottom (text never covers the art); portraits stand on the band. Chapter changes black out, show the chapter card (`chapters[].card`), and fade back in. Home button (top-right) returns to the menu.
- Hotspots: `type` enter|examine → own cursor, pulsing marker with icon + label (always shown on touch), min 56px touch target, slow camera zoom into the spot on click (enter fades to black).
- Ending II: almost-kiss → one page scrolled slowly (hold → her face → his face → pull back, `views`) with the lullaby warping 1→3 over a heartbeat → the rip seen from afar, the camera creeps in (`approach`), the close-up slams, music cuts mid-beat, silence, red drains to black.
- Layout: everything sits on a 2:3 art plate that covers the stage; phones in portrait fill the screen and crop the sides. Hotspot/glow coordinates are % of the plate.
- Main menu: `meta.menuBg` (assets/bg-main-menu.jpg, 2:3 crop of images/main_menu_bg.png with its baked title faded out), `meta.logo` (assets/logo-hansen-bell.png), Start/Continue framed buttons and a music toggle (also in game, top-right; mute is remembered). Menu music = `meta.menuMusic`.
- itch.io: `tools/build-itch.sh` → `dist/the-hansen-bell-itch.zip` (index.html at root, game files only).
