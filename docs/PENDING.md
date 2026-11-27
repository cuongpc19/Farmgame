# Pending: work to pick up next time

Paused on 2026-10-29 at night (user: "thôi tạm dừng các việc đi, note các việc còn pending vào thư mục Farmgame để hôm
sau làm tiếp"). What the game does now is in CLAUDE.md, top section. Below is what is still open, roughly in order.

## 1. State of the working copy

- **Nothing of 2026-10-29 is committed or pushed.** That covers the stage 2 start, the rice field and its rings, the stage 2
  town, the quest chain, the upgrade redesign, the wheelbarrow lending and the gifts. A commit was blocked because the user
  had not asked for one that time.
- **GitHub Pages is unchanged.** https://cuongpc19.github.io/Farmgame/ still serves the 2026-10-28 build. When the user says
  so: commit on `main`, push, then rebuild Pages. Pages is deployed by hand: `npm run build`, copy `dist/` and an empty
  `.nojekyll` into a fresh folder, `git init`, branch `gh-pages`, commit, then `git push -f origin gh-pages`.
- **Typecheck passes** (`npx tsc --noEmit`). No CrazyGames build has been made since these changes.
- **New plans, all untracked:**
  - `start2`, `start2_run`, `first_upgrade`, `barrow_crew`, `barrow_look`, `base_wide`;
  - `pt_hits.js` (chop counter);
  - the paused playtest's `pt_*`. `pt_bot.js` now buys the "★ BEST PICK" row first.
- **Dev server:** `npx vite --port 5175 --strictPort`. Test link: `http://localhost:5175/?reset=1`; the phone uses the PC's
  LAN IP, which was 192.168.167.57.

## 2. Check what was built on 2026-10-29 (one test round, then fix)

The design was checked by the arrow-following bot and a few targeted plans. These have not been checked yet:

- **Hiring timing.** The user asked for hiring 2 minutes later. After the last reorder, 1034 comes after 1037 "Rent the
  Field Mower". Timing has not been measured: run `start2_run` with `__bot.stopAt=1038`. That afternoon the bot reached
  1034 at about 3 minutes of game time; the goal is about 5 minutes.
- **The first minute, played by a person.** Bot: the first upgrade at about 32 s of game time, then 20 bamboo in 21 chops.
  Check by hand on a phone that the Workshop's "★ BEST PICK" row is the first thing noticed, and that the toast after
  buying reads well.
- **The daily gift and hen house after 3 minutes of play** (`UNLOCK_AFTER`, counted in `S.played`). Not tested yet; headless
  runs may not count `S.played`. Day 1 should pay $1,000, day 2 $2,000.
- **The rings in play.** After the first two Steel Tools upgrades:
  - ring 2 (orange trees and copper) should take 2 chops, then 1;
  - ring 3 (silver, gold, emerald) should feel slow, and the Chainsaw (`CHAINSAW` x2.5, base 50) much faster there.
  Balance by hand: time per block in each ring with each tool, and when the player reaches 40 % (1040) and the Chainsaw quest.
- **Old saves:**
  - a save of the old stage 1 should restart on stage 2 with cash, tools and upgrades kept;
  - saves with `qv` 2 or 3 (only the user's test saves from that day) should keep their place in the chain.
- **Crew strength with the new curves.** A worker lent the Steel Tools scales by `power / 10` (`WorkerUnit.setGear`). At 95-300
  power that is 9.5-30x their own: check it does not make lent tools absurd. Carriers' hand capacity also grows with the
  player's basket level (one carrier held 101 items).
- **The pushed wheelbarrow does not collide** with blocks or buildings (it is placed 1.6 m ahead of the farmhand). Check it
  does not visibly sink into trees or houses; if it does, give the pushing worker a larger body radius.
- **Other tools' upgrades** now climb 4 decoded levels a purchase (`FAST`). Their lists end sooner (about 25 purchases):
  check that none reaches MAX unreasonably early.

## 3. Guidance findings not acted on yet

`docs/playtest_2026-10-29.md` is the paused agent's report. It ranks 12 guide problems found on the old stage 1 flow;
**the first one** (the arrow sends you into a house with harvest on your back) **is fixed**. Several of the others still apply
to stage 2. Re-check each one against the new flow before fixing:
- the wheelbarrow's cargo being forgotten by the arrow (cargo in the barrow, arrow at the tray or a house);
- no arrow with a full back after the tutorial, while the 30 s "stuck" rule never fires on count or % quests;
- "Drive a Machine" pointing at the wheelbarrow;
- deliver quests ignoring products on the back or on a tray;
- driving a machine that carries nothing hides the goods on the player's back;
- pans and arrows toward things not yet affordable;
- Mill and Forge goods mixed on one back;
- walking to the Farm Shop over the Workshop pad opens the Workshop sheet;
- "Finish Stage" has nothing pointing at the clear button;
- modals and instant quests landing inside the tutorial.

## 4. From the genre research

`docs/research_2026-10-29.md` holds the full report (a copy of `Newgame/reports/Sức hút arcade idle nông trại.md`).
Done: SPEED as the first can, the "Farm 1 is harvested" toast, upgrades you feel, and "Sell Cut Emeralds" (the gem name
clashed with the purple currency). Still open:

- **Telemetry for the first minutes:** seconds to the first cut, the first sale and the first purchase, plus the share of
  players past 1 minute (CrazyGames wants 80 %+). The game has no own Firebase or GA yet (see 6).
- **Quest 1040 "Harvest 40 %"** is one long % bar, the shape of a Quarry Crush quit point. Consider splitting it into
  steps, or showing what the next ring gives.
- **Renting machines per stage** (as the original, user 2026-10-25) is the most criticised point in reviews of the original.
  This is the user's decision to keep or change.
- Don't take back what was given; warn before a boost runs out.

## 5. Map and town for the later stages

- **Rings on stages 3-10.** Only stage 2 has rings (`RINGS`) and its own town (`PLANS[2]`). Stages 3-10 keep the original's
  depth profile and the old town rows; the old town has the far-west houses the user disliked on stage 2. Do them stage by
  stage. The town of each stage needs a look at its base and its fields' mouth (`mapdraw.py`, plan `base_wide`).
- **The earlier "later" list** (docs/FARM.md): each later stage opens one new kind of rock, and the old trees get harder.

## 6. Before a CrazyGames submission (unchanged from 2026-10-28)

- **The economy and the quest chain are still the original's numbers**, now with our own changes on top (`STEPS`, `FAST`,
  `QUEST_TARGET`, `PACE`). `build:crazy` prints "CHUA NEN NOP" until `src/data/orig` is no longer what the game's data comes from.
- **The public GitHub repo `cuongpc19/Farmgame` contains `src/data/orig/` and `docs/ORIGINAL_DATA.md`** (the decoded
  original). This is the user's decision:
  - make the repo private (GitHub Pages then needs a paid plan);
  - or remove those files from the history with a force-push (the Pages link stays).
- **Own Firebase project and GA property:** `telemetry.ts` `DB` and `analytics.ts` are empty on purpose. Ask the user which
  Google account to use first.
- **Store material and name:** covers, listing text, a hosted privacy page, and the final name ("Farm Valley" is a working
  title; candidates are in FARM_RESEARCH.md §5). `CRAZYGAMES.md` is still Quarry Crush's text.
