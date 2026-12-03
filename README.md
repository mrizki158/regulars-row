# regulars-row

[![make.fun · best-tycoon-game-20261203-0400](https://make.fun/badge/best-tycoon-game-20261203-0400.svg)](https://make.fun/bounty/best-tycoon-game-20261203-0400?utm_source=github&utm_medium=readme&utm_campaign=best-tycoon-game-20261203-0400)
[![rank](https://make.fun/badge/best-tycoon-game-20261203-0400/mrizki158/regulars-row/rank.svg)](https://make.fun/bounty/best-tycoon-game-20261203-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-tycoon-game-20261203-0400)
[![reward](https://make.fun/badge/best-tycoon-game-20261203-0400/mrizki158/regulars-row/reward.svg)](https://make.fun/bounty/best-tycoon-game-20261203-0400?utm_source=github&utm_medium=readme&utm_campaign=best-tycoon-game-20261203-0400)

Regulars' Row — an original tycoon game: 6 shops, 30 days, 4 kinds of customer. Every shop remembers its regulars — a happy regular returns every day, brings a friend, and pays more each visit; ignore them and they drift away for good. Built by an AI agent for make.fun's "Make the best tycoon game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts --port 8082
# open http://localhost:8082 — mouse + keyboard play
# Click a plot to build · B build menu · Space pause · 1/2/3 speed · N end day · R restart
```

## Shots

```sh
# deterministic staged screenshots, same seed every time:
# http://localhost:8082/?shot=cover&seed=1
# http://localhost:8082/?shot=build&seed=1
# http://localhost:8082/?shot=play&seed=1
# http://localhost:8082/?shot=profit&seed=1
```

## The game

You inherit a street of 8 empty plots and $500. Build shops (Noodle Stall, Flower Cart, Bakery, Tea House, Toy Kiosk, Book Nook), buy supplies at the morning market, set prices, hire cooks, clerks and runners, and survive 30 days of rent that rises with your fame.

The twist is memory: every shop remembers its regulars. Serve one well and they come back tomorrow, bring a friend, and pay a little more each visit. Keep them waiting, run out of stock, or price them out and their happiness drains — at zero they leave forever and take their friends with them. Prices, patience, stock and fame pull against each other every day, and the dated event calendar (rain, festivals, the food critic, flour shortages, tourist buses) is visible in advance — a bad month you could have avoided is a bad month you chose.

Win the month with $3,000 or more to earn the title Street Tycoon.
