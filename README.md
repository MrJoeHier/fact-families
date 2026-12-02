# Man vs. Math: Fact Families Treasure Hunt

Play the game: **https://mrjoehier.github.io/fact-families/**

A classroom game for fact families (addition, subtraction, multiplication, and division). Students play on iPads, Chromebooks, or computers. Progress saves on the device (guest play). No sign-in is required.

## The story

Rex Ranger, age 10, gets home from school and tells Mom that a dirty rascal named **Pirate Pete** stole the map to the ruby treasure. Mom says he can chase Pete only after his homework, so every math minute is homework. The whole game is one quest across **Pirate Island**. At the end, Pete tumbles into the lagoon, his parrot drops the ruby chest, and Rex brings the rubies home for dinner.

- **Title:** tap anywhere to hear Rex's narration (🔊/🔇 mutes all voices). The first time on a device, the arcade **intro cutscene** (Rex and Mom) plays next. The tap starts the Man vs. Math theme on the title screen; Rex's first line ("Hi, I'm Rex Ranger, and this is Man vs. Math.") comes in about 6 seconds into it, and the theme ducks under his voice. It plays once (no loop) and fades when the title is left. The intro cutscene itself has no theme. It can be replayed from the title (🎬 Intro) and from teacher tools.
- **Ending:** after landmark 10 comes the **Rowboat Duel**, a 4-level final sword fight (flat rock, fallen log, hilltop, then Pete's rowboat), answered on the keypad and faster every level, then the **dinner ending**. Teacher tools have "Play ending".
- In cutscenes, tap or press Space to go on. **Skip** (or Esc) ends the cutscene.

## How it works

1. One map with 10 landmarks, then the **Rowboat Duel** (landmark 11) and the ending. Each landmark has its own story and its own 4 levels:

| Landmark | Name | Math | Game | Status |
|---|---|---|---|---|
| 1 | Port Town Chase | Addition | Crossing | rebuilt: Pete snatches the map; level 4 has swinging cargo nets up to the Black Factor |
| 2 | Aboard the Black Factor | Subtraction | Runner | rebuilt: stern, main mast, cargo deck, bow; Pete slides down a rope below |
| 3 | The Treasure Hold | Multiplication | Cave | rebuilt: Lower Hold, Crate Stacks, Hammock Ropes, Cargo Maze; sleepy deckhands, rats, crates, a trapdoor; Pete's footsteps at the end |
| 4 | Crow's Nest Climb | Division | Climb | rebuilt: the main mast in a storm; Lower Rigging, Broken Ratlines, Yardarm Gaps, The Crow's Nest; barrels, a mop power-up, seagulls, loose sails, a swaying mast; ends with the crash on the reef |
| 5 | Shipwreck Reef | Mixed | Crossing | rebuilt: start on the tilted wreck; Floating Wreckage, Tide Flats, Wreckage Field, The Surf Zone; crabs, tide sandbars, sinking hull pieces, jellyfish, big waves, sea turtles; ends on Skull Island's beach with Pete's boot prints |
| 6 | Skull Island | Addition | Runner | rebuilt: follow Pete's boot prints through the jungle; Jungle Path, River Crossing, Rope Bridges, Boar Charge; rolling logs, vines, stepping stones, drifting logs, quicksand, swaying rope bridges, coconut-dropping monkeys, a charging wild boar; ends at giant Skull Rock as Pete climbs the cliffs |
| 7 | Cliffs of Insanity | Subtraction | Climb | rebuilt: up the face of giant Skull Rock beside the waterfall; Mossy Ledges, Broken Cliff Face, Beside the Waterfall, Up to the Skull; vines, boulders, cracked ledges that crumble and grow back, bouncing coconuts, waterfall spray; ends as Pete runs into the cave in the skull's mouth |
| 8 | Crystal Caves | Division | Cave | rebuilt: glowing crystal caves with Gorilla Guardians, cave bats and hard stone; Glowing Tunnels, Crisscross Tunnels, The Crystal Room, The Ruby Chamber; dig down to the ruby treasure chest and climb the crystal steps out; ends on the mountain top as the parrot takes the rubies to Pete, who laughs and runs off |
| 9 | Danger Mountain | Multiplication | Runner | rebuilt: racing down the mountain towards Shark Lagoon with coiled vipers (hiss, then a cartoon lunge: "Ouch!"), rolling boulders, falling rocks with a warning shadow, swaying canyon rope bridges and a mud slide you can't stop on; Jungle Trail, Rocky Slope, Canyon Crossing, The Mud Slide; ends on the lagoon shore as Pete rows away with the ruby chest |
| 10 | Shark Lagoon | Mixed | Crossing | rebuilt: a bright lagoon with mangrove roots, lily pads and Skull Rock behind; shark fins (a splash, never a bite), still rocks, log gators, dolphins that leap in arcs with Rex on board, whirlpools that pull sideways and faster diving turtles; Mangrove Roots, Mangrove Channel, Open Lagoon, Catch Pete; the last lane is Pete's rowboat rocking back and forth, and landing in it starts the Rowboat Duel |
| 11 | Rowboat Duel (Final Duel) | Mixed | duel | rebuilt (Joe 2026-12-01): a 4-level sword fight using facts Rex hasn't mastered (mixed review once all are), a lightning round that gets faster each level: 1 The Flat Rock (tide pools), 2 The Fallen Log (jungle stream), 3 The Hilltop (grassy hill above the lagoon), 4 The Rowboat. Answer timings per level (spin / strike / Pete strikes / flip = 3 right in a row under): L1 1 s / 2 s / 3 s / 5 s; L2 0.85 / 1.65 / 2.5 / 4.2; L3 0.7 / 1.3 / 2.0 / 3.4; L4 0.55 / 1.0 / 1.6 / 2.8; between strike and Pete's strike the swords clash and nobody moves. Pushes needed to beat Pete: 6 on every level (Joe t193u; was 3, 4, 4, 5; the arena is unchanged, the steps just get smaller); animations also speed up (100%, 90%, 80%, 70%). When Pete loses levels 1-3 Rex knocks him off the terrain (off the rock's edge onto the sand, off the log onto the far bank, off the hilltop down the slope; no splash), he lands dazed, gets up ("Ye can't catch me!") and runs off to the RIGHT with Rex following; the next level opens with Pete entering from the LEFT (running right, Rex right behind him, then Pete turns and swords up), so the chase reads across screens. Rex pushed back 3 on any level = over the edge (splash, or a tumble down the hill), one life, and he replays the SAME level. Losing his last life = "PETE GOT AWAY!", then a math minute, then the duel restarts at level 1. Leftover lives from Shark Lagoon carry into the duel's math minute and are added to the lives it earns. Level 4 win = Pete into the lagoon, then the full-screen MISSION ACCOMPLISHED! celebration (Rex up close in his rowboat holding the rubies up, waving goodbye while Pete thrashes in the water, ~10 s victory song, confetti, +5,000 count-up, Continue) and the +5,000 bonus is paid once ever (it replaces the old 1,000 for Pete into the drink); then the win card and the ending. Duel points: strike 50, spin 100, flip 300 per move; the final win 5,000 once. Preview the celebration: `?debug=1&mission=1`, `__FF.previewMission()`, or teacher tools. Code: `DUEL_LEVELS` in `src/app-part.js`. QA preview: `__FF.duelLevel(n)`, `?debug=1&duel=N`, or teacher tools: pick 11 and Level 1-4, then Play arcade (no points). |

Older saves move to the new map at Aboard the Black Factor (landmark 2), keeping treasure and mastery.

The treasure map shows the story's world: Port Town on the mainland, the Black Factor at sea (landmarks 2–4 are on the ship: deck, hold, crow's nest), Shipwreck Reef, and Skull Island with its jungle, Skull Rock (cliffs above, crystal caves below), Danger Mountain and Shark Lagoon, where Pete's rowboat waits for the duel. It's drawn as an old sea chart: torn, scorched parchment edges, folds and coffee stains, rhumb lines and an ornate compass rose, inked landmark illustrations and a friendly sea serpent. It's now 8-bit pixel art: numbers only on the stops (no name tags), landmark 5 out in open water, no ? badges, and Danger Mountain as a long range with Skull Rock as its front face (7 on top of the skull, whose mouth is a dark cave opening), 8 down in the crystal cave with a ruby treasure, 9 back up on the snowy peak, 10 on the lagoon's edge (the trail zigzags 6-7-8-9-10), and a checkered flag across the lagoon on the sandy spit by the lagoon mouth to end the trail. The 11 stops and their tap targets stay the same on computers and iPads.

The game is landscape only. A phone or iPad held upright gets a full-screen "Turn your iPad sideways" cover (the game pauses underneath); computers never see it.

The Black Factor is a proper pirate ship everywhere it shows up (Port Town Chase level 4, Aboard the Black Factor, the Treasure Hold, the Crow's Nest Climb, the backdrops, the map, the title and the lose screen): big dark weathered sails and a kid-friendly Jolly Roger, with BLACK FACTOR on the hull.

2. At each landmark, a parchment banner tells the story. A one-minute math round (20 facts) in that landmark's operation earns lives. Each landmark's math minute has its own pixel backdrop (port town, ship deck, hold, storm mast, reef, jungle, cliffs, crystal cave, mountain, lagoon, and a sunset rowboat for the duel). The fact board stays solid and the dots, messages and counter sit on solid parchment pills, so the scene never lowers contrast (`src/scenes-part.js`).
3. Next come **4 arcade levels**, each harder than the one before. Landmarks 6–10 start harder than landmarks 1–5. The 40 levels are made from the four hand-made games. Each level changes speed, enemies and timers, mirrors or flips the layout, moves coins, and adds hazards.
4. Running out of lives sends you back to a math minute. Win it to continue on the **same** level. Clearing a landmark's 4 arcade levels (or Shark Lagoon, before the duel) carries leftover lives to the next landmark. Every landmark, the Rowboat Duel included, still starts with its math minute even if lives were carried over; the lives earned in that minute are added to the carried lives. A math win starts with 1 base life, plus 1 extra life per full 10 seconds left, plus 1 for a perfect round.
5. Landmarks 1–5 ask for the answer after the equals sign. Landmarks 6–10 mix in missing first and second numbers. Answers are checked as you type. Each fact form needs 3 quick correct answers to "explode." An exploded fact never comes back, so facts conquered only goes up (once a whole pool is exploded, the math minute drills a light review that changes nothing). Mixed landmarks draw from all four operations.
6. **Points** (Joe, 2026-12-01). A right answer on the first try in 2 seconds or less (the same line that changes a fact's color) earns 100; over 2 up to 5 seconds earns 50; slower, wrong, or wrong-then-right earns 0. Each exploded fact earns 300 (exploded facts never come back, so once per fact). Mastering every fact in one operation, in all three formats (answer after the equals, missing first number, and missing second number), awards 10,000 points once for that operation (Joe 2026-12-01: 10000) and opens a unique celebration (addition stacks coins, subtraction peels away, multiplication bursts a grid, division shares a treasure); the points are saved the moment the last fact is mastered, and the screen waits until the math round or arcade/duel level is over. Teacher tools can preview each celebration without awarding points. Winning a math minute adds a time bonus of 1 point per 1/30 second left, plus 1000 for a perfect round (no mistakes). Coins and gold earn 150 each, once per coin (coins left behind can still be picked up on a replay). Arcade levels pay 200 / 400 / 600 / 800 for levels 1-4, once each; there's no extra landmark bonus. In the Rowboat Duel a strike earns 50, a spin 100, a flip 300, and the final win (Pete into the lagoon, Mission Accomplished) 5000, once; a clash or Pete's strike earns 0. Streaks, color changes, jumps, hops and traps earn 0. Points never go down and stay separate from coins/treasure. The total shows in the header (math and duel), on the map, and as the arcade's top-right score; every award pops up as "+N", and win cards list the round's points. Teacher Jump / "Play arcade" turn points off on that device until Reset, and Arcade Test runs earn nothing. QA: `qa/points.test.py`.
7. Progress saves on this device: landmark, arcade level, lives, treasure, collected coins, points, and facts mastered. Coins you already picked up stay collected when you replay a level (Arcade Test keeps them fresh; Teacher Reset clears them). The title shows **Continue**.

8. **Accounts and the scoreboard** (built; teacher preview only, see below). Students sign in with their Surviving Long Division name and password (same Firebase project, same site, so signing in or out of one game signs in or out of both). Creating an account stays open with no approval. Guest play still works; signing in folds the guest progress on that device into the account (furthest journey, every exploded fact, all coins, the higher points) and removes the guest save. Saves happen only at milestones (end of a math minute, an arcade level won, out of lives, the ending, sign-in, leaving or hiding the page, coming back online), so the shared free Firebase plan isn't strained; a save made offline stays on the device (`ff.acct.v1`) and goes up later. Fact Families writes only its own collections, `ff_users/{uid}` (private progress) and `ff_board/{uid}` (public row); it only reads Long Division's `users/{uid}.name` and `admins/{uid}`. The **🏆 Scoreboard** ranks: beat Pete first, then landmark, then level, then points, then whoever got there first; each row shows facts mastered (never goes down). It opens from the title, the map's 🏆 button, after each arcade level, after the ending, and the teacher tools, and always opens at the top (your row is highlighted with YOU but it never scrolls to it; live updates keep your scroll spot). The board is only listened to while it's open. Teachers (`admins`) also see hidden rows and can Hide/Show, Rename, Remove and download a CSV; hide and rename are separate from Long Division's. Teacher Jump / "Play arcade" journeys don't post to the board. Beating Pete in the duel saves right then. Code: `src/cloud-part.js` (FFCloud) and the account/board parts of `src/app-part.js`.
   - **Teacher preview (live now):** the ff_ rules are published, but students can't see any of this yet. Open the live site once with `?preview=1` (remembered on that device until `?preview=0`): the title gets one small **🔑 Teacher preview · sign in** button (nothing else changes). Sign in with the teacher account (the same `admins` account as Long Division's Teacher screen, e.g. **Mister H.**). An account that isn't in `admins` is signed straight back out and the board stays hidden; "Create account" is hidden too. Without the switch no Firebase code loads and no account/board UI is drawn (checked in `qa/cloud.test.py`). A teacher's own play posts a row to the board; remove it with Teacher → Remove.
   - **Opening it to students:** set `FF_PUBLIC = true` in `src/cloud-part.js`, `bash src/build.sh`, merge. (The gate is `enabled() = EMU || (FF_CLOUD_LIVE && (FF_PUBLIC || preview))`; `FF_PUBLIC` also un-hides sign-up and the board for everyone.)
   - **Tests:** `cd firebase/tests && npm test` runs Long Division's rules tests (copied unchanged) plus the Fact Families rules tests on the Firestore emulator. `qa/cloud.test.py` runs the whole sign-in/board flow against the auth + Firestore emulators with fake names (`?emu=1` only works on localhost; add `&public=1` to skip the teacher-only gate):
     `cd firebase/tests && npx firebase emulators:exec --only auth,firestore --project demo-mvm --config ../firebase.json "python3 ../../qa/cloud.test.py http://127.0.0.1:PORT/"` (needs Java and `npm i firebase-tools @firebase/rules-unit-testing firebase` in `firebase/tests`).

**Arcade Test:** the 🕹️ Arcade Test button (title screen, map, or teacher tools) opens a grid of every landmark and every level (44 in all: 10 landmarks × 4 levels, plus the 4 Rowboat Duel levels at landmark 11). Each button plays that exact journey level, with 3 lives and no math. Test runs don't change the journey or the treasure total. Each arcade game has its own 16-bar chiptune (Climb a 6/8 sea shanty, Crossing a hopping tune, Runner a driving adventure theme, Cave a tiptoe treasure-hunt), quieter than the sound effects and a bit faster on harder levels.

Controls: arrow keys or WASD, Space to jump or hop, P to pause. In the cave levels, Z/Q digs left and X/E digs right. In the Crow's Nest Climb, walk into the mop to grab it: for a few seconds it swishes away barrels, cannonballs and seagulls. On iPads, big touch buttons sit beside the game.

Teacher tools: long-press the map title for one second, or open the site with `?debug=1`. You can jump to any landmark (1–11) and level, play the intro or ending, explode all facts, or reset.

## Run it locally

Open `index.html` from any static server, for example:

```bash
python3 -m http.server
```

Then visit `http://127.0.0.1:8000/`.

`assets/` holds fonts, pictures, and voice clips (`assets/audio/`, made with edge-tts). The title-screen music is the first 27 seconds of the Long Division Man vs. Math theme, with a fade-out baked in (`assets/audio/intro-theme.mp3`, copied from that game's `assets/music/main-theme.mp3`). The buildable source parts are in `src/` (`bash src/build.sh` writes `index.html`). `python3 build-single.py` writes a one-file copy.

## Tests

- `node qa/engine.test.js`
- `python3 qa/play.test.py http://127.0.0.1:PORT/`
- `python3 qa/climb.test.py http://127.0.0.1:PORT/`
- `python3 qa/arcade.test.py http://127.0.0.1:PORT/`
- `python3 qa/arcade-grid.test.py http://127.0.0.1:PORT/`
- `python3 qa/runner-rope.test.py http://127.0.0.1:PORT/`
- `python3 qa/runner-coins.test.py http://127.0.0.1:PORT/`
- `python3 qa/coins-persist.test.py http://127.0.0.1:PORT/`
- `python3 qa/intro.test.py http://127.0.0.1:PORT/`
- `python3 qa/streak-tones.test.py http://127.0.0.1:PORT/`
- `python3 qa/mastery.test.py http://127.0.0.1:PORT/`
- `python3 qa/crossing-levels.test.py http://127.0.0.1:PORT/`
- `python3 qa/levels-ramp.test.py http://127.0.0.1:PORT/`
- `python3 qa/cave-levels.test.py http://127.0.0.1:PORT/`
- `python3 qa/duel.test.py http://127.0.0.1:PORT/`
- `python3 qa/final-life.test.py http://127.0.0.1:PORT/` (last-life sting, music stop, yellow letters on the frozen arcade, no illustrated lose picture)
- `python3 qa/points.test.py http://127.0.0.1:PORT/` (points rules, pop-ups, screenshots)
- `python3 qa/scenes.test.py http://127.0.0.1:PORT/` (backdrops, contrast, map art)
- `python3 qa/rotate.test.py http://127.0.0.1:PORT/` ("Turn your iPad sideways" on upright phones/iPads only; pauses the game)
- `python3 qa/pirate-ship.test.py http://127.0.0.1:PORT/` (Jolly Rogers and dark, bigger sails wherever the Black Factor appears)
- `qa/cloud.test.py` (accounts + scoreboard; emulators only, see 8 above)
- `python3 qa/landmarks.test.py http://127.0.0.1:PORT/` (screenshots go to `$OUT`, default `/tmp/ffqa/`)
