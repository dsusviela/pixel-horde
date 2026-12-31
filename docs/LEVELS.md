# THE ROAD: levels that connect, and walking that matters

## The problem
The world is an endless flat plain (owner's call, 2026-08-26, to drop random obstacles). There is nowhere to go, a wave ends when
everything is dead, and apart from level and loot nothing done in one wave changes the next. Walking is only dodging.
This does not bring random obstacles back. It adds authored places, each built around one thing your feet do.

## Three rules
1. **Somewhere to go.** The party always sees the next place as a light on the road. The horde presses from behind and the sides, never blocks the way for good.
2. **Your feet are the verb.** Every place has one new thing walking does, learnt in ten seconds without text.
3. **It stays.** What you did in a place is still standing in the boss's arena, and again when you walk back. No menu, no score screen: you see it.

## Act 1: the Road Down (ends at Slagmaw), built
`G.mode==='road'`, the fourth card on the title screen. From code: `startRoad(place,{level,school,keep:{beacons:3,graves:5,piers:4,crystals:4}})` starts at any place; `keep` says what already stands in the arena.

| Place | What walking does | Together | What stays |
|---|---|---|---|
| Lantern Field | CARRY. It is dark, and spells only aim at what is lit. Walk over the ember to hold it: its light grows as you carry it, and most of the horde hunts you. That circle is also what burns when you spend it, on one of 12 lamps or 3 beacons | Touch a friend: they take it, and the hand-over burns what followed. The others escort | Each beacon is a brazier in Slagmaw's arena. A lit one drinks his brand; the brand, carried to a cold one, lights it |
| Barrow Rings | CIRCLE. Nine graves pour out the dead: singles, twins, three great mounds. Every walker leaves a glowing line; close it round a grave and twelve stones light, the grave shuts, and what is inside is destroyed. Any closed line kills, grave or not | Friends finish each other's line. Loose ends within 26 px are joined | Each grave left open lies still until his second phase, then feeds him. It can be shut there, and pays a heart |
| Lava Ford | COOL. Five channels. Rock forms under your feet and sinks four seconds later; walk over it twice and it stays. At each channel a hard pack comes in that spells only scratch: it runs out on your road and goes under. Pay climbs with the chain | Two abreast cool everything between them, and it stays | Each pier set (seven of them) is an island when his floor floods in phase three; rock still forms under a walker, but never lasts there |
| Crystal Pass | CUT. Four fields of crystal with a few thin ways open. Pushing into a shard aims your spells at it (two or three hits) and wears it down by itself, faster the longer you keep going. A shot is spent on the shard it meets; broken shards drop xp; ghosts come through the walls, the rest of the horde only by the way you cut. Reach a heart and the crystal rings: what is near shatters, and the ringing runs back down the field through everyone who followed | Two ways that meet ring too | Each heart taken stands as a crystal in his arena and stops his shots until his hammer breaks it |
| **Slagmaw** | About two minutes, with all of it standing: braziers, graves, islands, crystals. Whatever you skipped stands in the same spots and fights for him | | |

### What a skipped place does in his arena
Each thing you did helps, each thing you skipped hurts, from its own spot on the floor and with its own tell. Doing a place removes exactly its own threat, and so does ending it late, in the fight.

| Skipped | Threat | Tell | How it ends in the fight |
|---|---|---|---|
| Lantern Field: a cold brazier | Shades: one charges you, and one charges where you are heading; the wake burns for a breath | A pool of dark with blinking eyes; they widen and turn orange, then a lane fills | Carry his brand to it |
| Barrow Rings: an open grave | The dead climb out while he holds the hammer up and press you at the slam; from phase 2 they also feed him | The violet grave, and bodies clawing out | Walk a ring round it (from phase 2) |
| Lava Ford: an unset island | A geyser, from phase 2, about twice as fast in the flood: a gob at you, then one ahead of you. And no island to stand on | The hole glows and spits; a circle where each gob will land | Set the island in the flood |
| Crystal Pass: a red spire | It fires a fan of three at you (at a party five, then four through the gaps). And no crystal to stand behind | It reddens, its lines follow you, then hold still before it fires | Lean on it, or lure his hammer to it |

They are fair by rule: no player is picked by two sources within 2.2 seconds, no shade or spire starts a strike while the hammer is up, and nothing new starts while the pale safe disc stands. With more players each source picks more of them.

What play changed from the first design:
- The ember does not gutter. A light that shrinks punished one player alone; one that grows and is then spent gives everyone the same rhythm: gather, then burn.
- Every place ends its rhythm the same way: lead them in, then the place kills them. Lamp, ring, sinking rock and ringing crystal all pay more for a bigger pack.
- What you skipped is not lost. In the boss fight three of the verbs still work, at the worst moment, and pay a heart: shut a grave, set an island, carry the brand to a cold brazier.
- The arena holds fewer things than the road did (3, 5, 4, 4), so it takes the same share of what was done.
- Foes know one kind of path: your footsteps.
- Alone in the dark you get time to understand the ember: fewer foes until the first lamp burns (45 seconds at most), an ember left lying drifts to you, and once it bursts instead of letting a blow kill you.

## Act 2: the Burning Road (ends at Pyraxis)
The same verbs in pairs, so nothing new has to be taught: carry a frost ember across a ford (it cools wider, but slows its carrier); circle graves that crystal keeps regrowing over; two roads at once, where each half of the party opens the other's gate; a last climb with the Magma Tide behind you. Frost carried out feeds the Font in the Pyraxis fight.

## Act 3: the Road Back (ends at the Worldeater)
The Worldeater eats the land from below, and the party walks back up through Act 1's places in reverse, each in the state they left it: lit beacons still burn, sealed graves stay shut, open ones have multiplied, cooled stretches are still there. The final arena is whatever is left of the road.

## How it fits what exists
12 places and 3 bosses replace 17 separate waves and 3 bosses at about the same run length (75-90 s a place). Existing wave patterns (band, creep, stonefall, wards, dance, collapse) become the pressure inside places. The second path comes after Slagmaw as now. Boss Rush and Endless are untouched.

## Rules it must keep
Movement is the only input. No text needed: tells on the ground and in the light. Every place can be finished alone and scales 1-4. Skipping or failing a place is never a dead end: the road goes on and the boss is harder in a way you can see. No damage from the road's own mechanics that a player could not read. XP budget per wave is kept (see TODO-waves.md).

## How we know it works
`tools/test-road.mjs` checks each verb and full runs; `tools/road-lab.mjs` compares ways of playing; `tools/road-walk.mjs` compares walking with the old waves; `tools/road-shots.mjs` renders sequences. The players are the bots in `tools/playtest/road-bots.js`; nothing below is about people yet.
- Share of steps that end up somewhere else ten seconds later: old waves 30-38%, the road 67-72%.
- Bots that use the verbs finish the act alone, as a pair and as four (3 of 3 each, 4 to 5 minutes). A lone player who only runs in circles now gets out of Lantern Field (8 of 8, was 0 of 8). They then fall in Barrow Rings or the Lava Ford (0 of 3 finish the act).
- Slagmaw (`tools/road-boss.mjs`, level 9, 8 fights each). A bot that decides three times a second, with everything done: wins 8 of 8 at 1, 2 and 4 players, losing 38-50% of a health bar each. With nothing done: 4, 3 and 4 of 8, losing 121-174%. One place skipped: 5 to 8 of 8, losing 51-90%. A bot with perfect reactions and nothing done: 7, 7 and 6 of 8, losing 96-157% against 8-31% with everything done.
- Weakest signs: for a pair a skipped Crystal Pass costs hardly more health than none skipped, and alone Barrow Rings costs mostly time.
- Still open: the owner plays it and wants the next place.
