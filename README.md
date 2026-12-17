# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/zelucian/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/zelucian/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Entry for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9):
validate roughly a hundred thousand IBAN lines per test, one answer line
(`CC VALID`, `CC INVALID`, or `XX INVALID`) per input line, as fast as
possible in Node.js 22 with the standard library only.

## How it works

`main.ts` makes a single pass over the input bytes — no strings, no BigInt,
no regular expressions:

- The four-character head (two letters, two check digits) is parsed
  separately from the body. The checksum moves the head to the end, so the
  rearranged number is `body * 10^6 + headExpanded`; with `10^6 mod 97 = 27`
  a line is valid exactly when `(bodyMod * 27 + headMod) % 97 === 1`.
- The body is consumed in runs — up to 12 digits at a time, crossing the
  spaces between groups of four, and up to 4 letters at a time — each run
  folded into the running remainder with one multiply. Reductions mod 97
  are batched, and every intermediate stays far below 2^53, so all
  arithmetic is exact.
- Lines decided early (bad leading letters, bad check digits, a
  pattern-breaking character, a 31st body character) skip the rest of the
  line with a native `Buffer.indexOf` memchr.
- Answers are written into one preallocated buffer and flushed with a
  single write.

## Run

```sh
node main.ts
```

Reads the only file in `MAKEFUN_INPUT_DIR` (fallback `/input`) and writes
the corresponding `.out` file in `MAKEFUN_OUTPUT_DIR` (fallback `/output`).

## License

MIT — see [LICENSE](LICENSE).
