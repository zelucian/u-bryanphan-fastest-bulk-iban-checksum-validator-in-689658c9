// Fastest Bulk IBAN Checksum Validator (make.fun)
//
// One pass over the input bytes; no strings, no BigInt, no regex.
//
// The checksum moves the first four characters to the end, so the head
// (two letters + two check digits) is parsed separately from the body:
// the rearranged number is body * 10^6 + headExpanded, the head always
// expands to exactly 6 digits, and 10^6 mod 97 = 27. A line is therefore
// valid exactly when (bodyMod * 27 + headMod) % 97 === 1, with bodyMod
// accumulated while scanning and headMod computed in one modulo at the end.
//
// The body is consumed in runs: up to 12 digits at a time (crossing the
// spaces between groups of four) folded into the remainder with a single
// multiply, and up to 4 letters at a time likewise. Before a digit run the
// remainder is reduced below 97, so remainder * 10^12 stays far below 2^53
// and every intermediate integer is exact; after a run it is reduced again
// once it passes 10^7 (a 4-letter run from a remainder of at most 10^7
// reaches at most 10^15, also exact). Runs are capped so the body count
// never exceeds 31: a 31st body character already decides the line.
//
// Lines decided early (bad leading letters, bad check digits, a
// pattern-breaking character, or a 31st body character) skip the rest of
// the line with Buffer.indexOf, a native memchr. Most heads are compact
// even in grouped layouts, so a 4-byte fast path tries letter/letter/
// digit/digit before the general space-skipping parse.
//
// Output goes into one preallocated buffer sized at half the input (an
// answer line is at most 11 bytes and input lines average far longer),
// doubled on the rare line that would overflow it, and written once.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const POW10 = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000,
  100000000, 1000000000, 10000000000, 100000000000, 1000000000000];

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inputDir)[0];
const buf = readFileSync(inputDir + '/' + name);
const n = buf.length;
let out = Buffer.allocUnsafe(Math.max(64, n >> 1));
let i = 0; // read offset in buf
let o = 0; // write offset in out

while (i < n) {
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2 + 64);
    out.copy(bigger, 0, 0, o);
    out = bigger;
  }

  // ---- head: two letters, two check digits ----
  let c0, c1, v0, v1, d2, d3;
  let headOk = false;
  if (i + 3 < n) {
    const b0 = buf[i], b1 = buf[i + 1], b2 = buf[i + 2], b3 = buf[i + 3];
    v0 = (b0 | 32) - 87; // 10..35 exactly when b0 is A-Z or a-z
    v1 = (b1 | 32) - 87;
    d2 = b2 - 48;
    d3 = b3 - 48;
    if (v0 >= 10 && v0 <= 35 && v1 >= 10 && v1 <= 35 &&
        d2 >= 0 && d2 <= 9 && d3 >= 0 && d3 <= 9) {
      c0 = b0 & ~32; // upper-case
      c1 = b1 & ~32;
      i += 4;
      headOk = true;
    }
  }
  if (!headOk) {
    // General parse: spaces may sit anywhere, and each of the first four
    // non-space characters decides which answer a bad line gets.
    while (i < n && buf[i] === 32) i++;
    let b = i < n ? buf[i++] : 10;
    v0 = (b | 32) - 87;
    if (v0 < 10 || v0 > 35) {
      if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
      out[o++] = 88; out[o++] = 88; out[o++] = 32;
      out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
      out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
      continue;
    }
    c0 = b & ~32;
    while (i < n && buf[i] === 32) i++;
    b = i < n ? buf[i++] : 10;
    v1 = (b | 32) - 87;
    if (v1 < 10 || v1 > 35) {
      if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
      out[o++] = 88; out[o++] = 88; out[o++] = 32;
      out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
      out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
      continue;
    }
    c1 = b & ~32;
    while (i < n && buf[i] === 32) i++;
    b = i < n ? buf[i++] : 10;
    d2 = b - 48;
    if (d2 < 0 || d2 > 9) {
      if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
      out[o++] = c0; out[o++] = c1; out[o++] = 32;
      out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
      out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
      continue;
    }
    while (i < n && buf[i] === 32) i++;
    b = i < n ? buf[i++] : 10;
    d3 = b - 48;
    if (d3 < 0 || d3 > 9) {
      if (b !== 10) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }
      out[o++] = c0; out[o++] = c1; out[o++] = 32;
      out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
      out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
      continue;
    }
  }

  // ---- body: 11..30 letters/digits (total length 15..34) ----
  let rem = 0;
  let cnt = 0;
  let ok = true;
  while (i < n) {
    const b = buf[i++];
    if (b === 10) break;
    if (b === 32) continue;
    if (b >= 48 && b <= 57) {
      // Digit run of up to 12, crossing spaces between groups.
      let acc = b - 48;
      let taken = 1;
      let lim = 12;
      if (cnt + lim > 31) lim = 31 - cnt;
      while (taken < lim) {
        const nb = buf[i];
        if (nb >= 48 && nb <= 57) { i++; taken++; acc = acc * 10 + (nb - 48); }
        else if (nb === 32) i++;
        else break;
      }
      cnt += taken;
      if (cnt > 30) { ok = false; break; }
      if (rem > 96) rem %= 97;
      rem = rem * POW10[taken] + acc;
    } else if ((b | 32) >= 97 && (b | 32) <= 122) {
      // Letter run of up to 4, crossing spaces; each letter is two digits.
      let acc = (b | 32) - 87;
      let taken = 1;
      let pow = 100;
      let lim = 4;
      if (cnt + lim > 31) lim = 31 - cnt;
      while (taken < lim) {
        const nb = buf[i];
        const nv = (nb | 32) - 87;
        if (nv >= 10 && nv <= 35) { i++; taken++; acc = acc * 100 + nv; pow *= 100; }
        else if (nb === 32) i++;
        else break;
      }
      cnt += taken;
      if (cnt > 30) { ok = false; break; }
      rem = rem * pow + acc;
    } else {
      // Punctuation or a non-ASCII byte: the pattern cannot match.
      ok = false;
      break;
    }
    if (rem > 10000000) rem %= 97;
  }
  if (!ok) { const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1; }

  let valid = false;
  if (ok && cnt >= 11) {
    const headMod = (v0 * 10000 + v1 * 100 + d2 * 10 + d3) % 97;
    valid = ((rem % 97) * 27 + headMod) % 97 === 1;
  }

  out[o++] = c0; out[o++] = c1; out[o++] = 32;
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73;
    out[o++] = 68; out[o++] = 10;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
  }
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outputDir + '/' + outName, out.subarray(0, o));
