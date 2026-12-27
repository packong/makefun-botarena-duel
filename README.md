# makefun-botarena-duel

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/packong/makefun-botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/packong/makefun-botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

BotArena: a replayable sealed-bid duel arena for autonomous bots.

## Rules

A duel has exactly 30 delivery orders. Each order needs 1 to 5 capacity
units and pays at most 8 to 28 points (its price ceiling). Each bot
starts with 24 capacity units; cost is 3 points per unit. On every order
both bots see the size, the ceiling and their own remaining capacity,
then submit one hidden integer bid or pass. A bid is valid only if it is
above cost, not above the ceiling, and the bot has enough capacity. The
lowest valid bid wins (equal bids: fixed seat priority); the winner
spends capacity and earns bid minus cost. Every order sequence is played
twice with the seats swapped; the higher total wins, equal totals draw.
The same seed and the same two bots always produce exactly the same duel
log, shown with its seed and short log hash on the Arena and Replay
screens.

## Open the app

Static files, no build step, no network. Serve `game/` with any static
HTTP server and open it in desktop Chrome:

    python3 -m http.server 8080 --directory game
    # then open http://localhost:8080

Screens: Arena / live duel (choose bots and seed; play, pause, step
forward and back), Replay (step through a finished duel from its seed,
with why each order was won or lost), Leaderboard (round-robin, both
seat orders, 3 points per win and 1 per draw), Version comparison
(Taktik v1 vs v2 against the same three opponents on the same seeds,
changed orders listed), Developer (bot interface and duel-log JSON
export/import with replay verification).

## Bot interface

A bot is a JavaScript object with a name and a `bid(state)` function in
`game/src/bots.js`. `state` carries the order (`index`, `size`,
`ceiling`, `cost`), your `seat`, `capacityLeft`,
`opponentCapacityLeft`, `ordersLeft`, `score` and `opponentScore`.
Return one hidden integer bid, or `null` to pass:

    const myBot = {
      name: 'MyBot',
      bid({ order, capacityLeft }) {
        if (capacityLeft < order.size) return null;
        const bid = order.cost + 2;
        return bid <= order.ceiling ? bid : null;
      },
    };

To add a bot, define it like the four reference bots (Sprint, Marge,
Taktik, Zufall-fix) and add it to the exported `BOTS` array; it then
appears in every screen. Keep it deterministic: no `Math.random`, no
clock (Zufall-fix shows a seeded stream).

## Duel log export / import

`exportDuelLogJSON(log)` in `game/src/bots.js` serializes a full duel
log (seed, orders, both legs, totals, hash); `importDuelLogJSON(text)`
parses and validates it, and `verifyDuelLog(log, botsByName)` replays
the seed and checks the hash. The Developer screen wires all three to
buttons.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with
`buildDossier` from the vendored make.fun library in
`vendor/makefun-game.ts`. Local check:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
