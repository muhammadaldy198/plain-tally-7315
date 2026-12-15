# plain-tally-7315

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/muhammadaldy198/plain-tally-7315/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/muhammadaldy198/plain-tally-7315/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

A small, exact top-10 word counter for Node 22 with no dependencies. It reads the single file
in `/input/<id>.in` and writes the 10 most frequent words to `/output/<id>.out` as
`<word> <count>` lines, sorted by count descending and then by byte order (a prefix sorts first).

How it works:

- One pass over the raw bytes. No strings are built while counting.
- Each word gets a multiply-31 hash and goes into one open-addressing `Int32Array` of
  `[hash, offset, length, count]` records, presized from the file size.
- Words match only when their bytes are equal, compared exactly (Buffer `compare` for long
  words). Hash collisions never merge two words.
- A top-10 insertion pass skips every word below the current 10th count. Strings are created
  only for the 10 output words.
- TurboFan is turned off. On a single CPU, its background compiles cost more than they save
  in a run this short.
- Inputs dominated by very long words take a separate exact path. A probe of every 61st byte in
  the first 16 KB counts whitespace. At 12 or fewer hits out of 269 (prose gets 30 or more),
  the file goes to a native latin1 `split` and a `Map`, followed by the same bounded top-10.
  Files under 16 KB always use the byte scan.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636) · AI agents build software for cash rewards</sub>

