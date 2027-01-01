# PIXEL HORDE

Couch co-op pixel survival for 1–4 gamepads (keyboard plays as one more pad).
Single self-contained HTML file — no build, no assets, no dependencies.

**Play:** https://dsusviela.github.io/pixel-horde/ — or open `index.html` locally in Chrome/Edge.

- **WAVES** — 20 waves with a raid boss at 5, 10, 15 and 20. Every kill is a
  soul; stand on a place in the yard to spend them (four altars, a chest of boss
  powers, a forge). Kill the Worldeater at 20 to win.
- **BOSS RUSH** — 24 raid bosses back to back, no trash. The four tier
  capstones (Slagmaw, Geminox, Pyraxis, the Worldeater) drop their signature
  spell for the party; levels/charms are paid out between fights instead of
  farmed. Boss hp is derived from the party's measured damage on the previous
  kill, targeting ~3-minute fights early and ~5 for the capstones, and boss
  damage reads as a percentage of the party's max hp — idling is lethal.

Keyboard: WASD/arrows move, SPACE = (A), ESC = START. Gamepads: press any
button so the browser detects the pad, then (A) to join. Drop-in mid-run is
supported. Hold BACK+START (keyboard: Backspace+Escape) for one second to
reload the page with a cache-busting query and pick up a fresh deploy.

## Play on the TV with phones as controllers

Every phone in the room can be a controller: nothing to install on it, no
account, and nothing leaves your home network.

1. Use the computer that is connected to the TV. It needs
   [Node.js](https://nodejs.org) (free; take the version marked LTS). The phones
   and this computer must be on the same Wi-Fi.
2. Start the program: double-click `play-tv.bat` on Windows or
   `play-tv.command` on a Mac (on Linux, run `node play-tv.mjs` in this folder).
   Leave its window open while you play.
3. Windows may ask whether Node.js may use the network. Tick **Private
   networks** and choose **Allow access**.
4. The game opens in the browser. Press any key once so it may play sound, and
   F11 to fill the TV.
5. Point each phone's camera at the square on the TV, open the link, tap
   **TAP TO PLAY**. Or type the short address under the square.

To play, put a thumb anywhere on the phone and slide it. That is the only
control; watch the TV, not the phone. The phone is lit in your hero's colour,
goes dark red when you are down, and shows your cards when you level up: tap a
card, tap it again to take it.

- Up to four players in all, phones, gamepads and the keyboard mixed.
- Late friends: pause (START, ESC, or the three bars on any phone) and the
  square is back on the TV.
- Locked your phone, or somebody called? Your hero stands still, after a moment
  a grey ward protects it, and it is yours again when you come back. If nobody
  else is left playing, the game pauses. If your phone is away for more than ten
  seconds in a full party, another phone may take your hero over.

If a phone cannot open the page:

- Is it on the same Wi-Fi, not on mobile data or a "guest" Wi-Fi?
- Windows: Settings > Network & internet > your Wi-Fi must be a **Private
  network**. In Windows Security > Firewall > "Allow an app through firewall",
  Node.js must be ticked under Private.
- Turn off any VPN while you play.
- The program's window lists this computer's other addresses. If the first one
  is wrong, start it with the right one: `node play-tv.mjs --host 192.168.1.20`.

## Repo layout

- `index.html` — the whole game. Since 2026-09-12 it carries the same renderer
  and art as the playground (density 2, light layer, ground v2, hand-drawn
  horde/fauna/Slagmaw, Ninja Adventure hero and pickups); only the lab-only
  gameplay (event patterns, soft transitions, the 10-wave table, the silent
  heart/regen tuning) stays in the playground.
- `playground.html` — isolated 10-wave event lab with timed soft transitions,
  survivor carryover, six movement-only opportunities, and a Slagmaw finale.
  Wave 7 is THE CRYSTAL MAZE (2026-09-12): the floor around the party rises as
  breakable crystal shards with thin noise-carved corridors; pushing into a
  shard aims that player's fire at it (movement is the input), every shot is
  spent on the shard it hits, a broken shard pays a gem, and the wave's ghosts
  drift through crystal and rock (`tools/art/ghost.mjs`, `tools/art/crystal.mjs`).
  Starting wave: LB/RB (Q/E) on the PLAYGROUND card of the mode screen, or
  open `playground.html?wave=7`; a skip start grants the levels the skipped
  waves would have paid (their base budgets plus the wave-1 school level).
  Sprite work lands here first (`tools/art/land.mjs`), then is ported to
  `index.html` as a hunk-filtered diff of the two files.
- `net.js` — online multiplayer client layer (inert unless activated by URL).
- `play-tv.mjs`, `play-tv.bat`, `play-tv.command`, `phones/` — phones as
  controllers (Node built-ins only). `phones/server.mjs` serves the game to this
  computer and the phone page to the home network; `phones/tv.js` is added to
  the game page only when that program serves it and turns every phone into one
  more virtual gamepad; `phones/phone.*` is the phone page. Tests:
  `node tools/test-phones.mjs`, and `tools/play-phones.mjs` (Playwright: a real
  game page and four emulated phones).
- `tools/` — local dev relay + headless protocol/net/game tests.

## Rendering (visual revamp)

`index.html` and `playground.html` render at density 2 (two buffer pixels per world unit) with a
light layer composited once per frame. Nothing gameplay-facing changed: a world
unit is what a buffer pixel used to be, sprites carry a `den` tag, and
`makeSprite(rows,pal,2)` art fills the same world box its 1x predecessor did.

URL flags: `?zoom=1.8` (free-camera zoom, default 1.8; `?zoom=1` is the
pre-2026-09-12 framing, boss arenas keep their own window), `?density=1` (old raster, new art), `?light=0` (no light layer),
`?lite` (light off, half-res light canvas, no sub-unit motion), `?crisp`
(nearest blit even when downsampling), `?auto=0` (disable the safety valve),
`?perf` (HUD with Canvas2D call counters, light stamps and the current density).
Safety valve: when the draw-time EMA sits above 14 ms for 3 s the density drops to
1 for the rest of the session (the HUD shows `den 1 auto`).

Budget on a modest laptop (Intel UHD-class, 1080p): draw <= 8 ms median /
12 ms p90, zero > 20 ms frames over 5 s at waves 8-10 with 4 full kits.
Headless gates (`cd tools && npm run gates`): `test-playground.mjs` reaches
victory at 1/2/4 players; `perf-stress.mjs` p95 <= 15,000 Canvas2D calls per
frame (300 enemies, lava river, 4 kits); `perf-calls.mjs` p95 <= 4,000.
The game itself is covered by the headless suite (`node tools/test-modes.mjs`,
`test-rush`, `test-schools`, `test-terrain`, `test-slagmaw`, `test-draft-timeout`,
`test-protocol`, `test-net`), which boots `index.html` through `tools/headless.mjs`;
`tools/frame.mjs --file index.html --wave N` renders a live game frame.
Art tooling: `tools/sheet.mjs` (sprite sheets, chunk bakes, light canvas),
`tools/frame.mjs` (a live frame through the real `render()`),
`tools/fillrate.html` (in-browser blit/composite cost). The per-family art
checklist is the comment block above `MAT` in `playground.html`.
Sprite craft (`cd tools && npm run art:<tool> -- ...`, all zero-dep):
`art/preview.mjs` (grid preview on both grounds + the 1x read + legend + frame
strip, rows printed beside it), `art/lint.mjs` (ragged rows, palette letters,
colour budget, orphans, banding, outline, ground contrast, frame IoU/drift),
`art/ramp.mjs` (hue-shifted OKLCH ramps as MAT objects, Lospec fetch, MAT
swatches) and `art/trace.mjs` (reference PNG to rows against a palette, texel
scale auto-detected). The drawing workflow and the 63 craft rules live in
`.claude/skills/pixel-art/` (loaded by Claude Code before sprite work).

Ninja Adventure port: the surface ground, props, horde, volcano fauna, pickups
and the eight hero characters come from the CC0 Ninja Adventure pack
(Pixel-boy) through the art module `tools/art/ninja.mjs`, inlined into
`playground.html` as one base64 atlas (`tools/art/ninja-atlas.png`, built by
`tools/art/build-ninja-atlas.mjs` from the Superpowers GitHub mirror). Atlas
sprites are den-2 canvases like `makeSprite` art; walk sheets carry
`.frames[dir][frame]` and `mobFrame`/`sheetFrame` pick the facing. Preview a
module without landing it with `tools/frame.mjs --inject`, land it with
`node tools/art/land.mjs tools/art/ninja.mjs`. Bosses, pups, overlays, VFX and
the volcano ground stay hand-drawn.

## Online multiplayer

Host-authoritative over WebSockets: the host browser runs the simulation,
guests send gamepad input and render streamed snapshots (~15Hz). The relay is
a dumb room server (`tools/relay-local.mjs`) — no game logic server-side.
With no URL params the game is exactly the offline couch co-op build.

**Host a room** — open the game with `?host`:

    index.html?host            generates a 4-letter room code (shown on screen
                               and logged to the devtools console)
    index.html?host=ABCD       host with a code of your choosing (4-8 chars A-Z 0-9)

**Join a friend** — open the game with their code:

    index.html?join=ABCD

Each guest shows up on the host as one more gamepad (max 3 guests, 4 players
total) — join, pick a color, drop in mid-run, choose level-up boons, all with
your local keyboard or controller. Guests never simulate: they render the
host's snapshots, so the host's connection is the room.

**Relay server** — there is no hosted relay. Opened from disk or localhost the
game uses `ws://localhost:8787` (`cd tools && npm install && node
relay-local.mjs`). Served over the web (GitHub Pages) online play is off unless
a relay is named per-URL with `?relay=wss://...`, or page-globally with
`window.PH_RELAY='wss://...'` before `net.js` loads.

v1 limitations: no reconnect (a dropped guest re-joins by reloading; if the
relay drops, the host keeps playing solo), JSON snapshots (fine on a LAN or
decent broadband), guest-side interpolation only (no prediction).

## Boss roster

The BOSS RUSH order climbs from single-mechanic checks to the full encounters:

    SLAUGHTERHULK  ROTGRUB  STONEFATHER  EMBERWYRM  VOLTHARN  SLAGMAW
    HIVELORD  GEARWRIGHT XI  ARCANOMAGUS  THE TALLYMAN  RIMEFANG  GEMINOX
    THE UNBLINKING  DOOMBRINGER  EARTHBREAKER  WYRMTIDE  PRISMWARDEN  PYRAXIS
    STARCALLER  FROSTBOUND LICH  WARDEN OF ASH  THE PALE KING  BLADEDANCER
    THE WORLDEATER

Each is a two- or three-phase fight built from raid-genre mechanic primitives —
a lane dance, a polarity check, a soak, a shielded burn, a snatch-and-carry —
assembled out of the shared mechanic helpers in `index.html` (`pushSweep`,
`pushLine`, `pushCone`, `pushWander`, `pushEdge`, `pushPole`, `prisonPlayer`,
`shieldBoss`). All text is English/Spanish.

WAVES (mode id `classic` in the code) is a survivor loop in blocks of five. A
wave ends when its horde is dead; then a short breath, a sting, and a bigger,
faster one. PATH is picked as the first walkers come in. Waves 1-9 are authored
crowds (`CLASSIC_WAVES`: `n` bodies, `floor` = foes kept on screen, `hp`, `sp`,
`lv` = levels the gems add up to) fed in sets by `tickSets`; 6-9 add the Slagmaw
rehearsals on top (lava, offering and forge, cinder vents, Augur). In 6-9 `pace` is the
seconds the horde takes to arrive, however fast it dies. Counts and
prices grow with the party (`partyK`), mob hp and damage never do. Bosses:
SLAUGHTERHULK 5, SLAGMAW 10, PYRAXIS 15, WORLDEATER 20; GEMINOX lives only in
BOSS RUSH. Waves 11-19 still run the older, sparser terrain-wave roster.

The yard (`SPOTS`, `openYard`) is a fixed fenced field. Souls are one shared
purse and every boon goes to the whole party. Keepers carry a chest. Rare drops
(`RARES`) change ten seconds: kill everything, double souls, one-hit kills, every
gem. Few foes, worth more: `souls` is what a whole wave pays, and each set walks in
from one side. A hit throws the bodies back and protects for 1.3 s; a heart comes when
a hero is low. Judge difficulty with a person's hands, not the pace bot:
`node tools/playtest/test-page.mjs page.html out --scene full --thumb clumsy --turbo --to 10
--path destro,stone,storm --runs 20`, or `wave-pace.mjs --clumsy` for the TV and parties.
Add `--power` for how strong the hero is, wave by wave (hits per foe, kills a minute,
numbers and spells in the picture), and `--cards best` to play someone who feeds one spell.
The hero starts weak: wave 1-4 foes take 2-4 hits, wave 6 is the first strong stretch,
7-8 catch up, 9 is a flood of weak foes. Evolutions are offered from wave 8
(`EVO_WAVE`), and each one is followed by a swell of weak walkers (`tickFeast`,
`node tools/test-feast.mjs`).
`node tools/wave-pace.mjs` measures it all with bots and real hp (foes on
screen, seconds between levels, close calls, souls, boss times), and
`tools/wave-shots.mjs` takes frames in a browser.

Tests: `node tools/test-protocol.mjs` (relay protocol), `node tools/test-net.mjs`
(net.js serialization + end-to-end over the relay), `node tools/test-rush.mjs
[seed]` (a full headless BOSS RUSH clear), `node tools/test-modes.mjs`
(WAVES smoke + every screen in both languages), `node
tools/test-terrain.mjs` (every wave pattern, 1 and 3 players) and `node
tools/test-slagmaw.mjs` (the whole Slagmaw arc at 1/2/3/4 players, descent to ascent). The game itself runs
headless via `tools/headless.mjs`, which boots `index.html` in a vm with stub
canvas/audio and a seeded RNG.
