// plain-tally-7315: top-10 word frequency over /input/<id>.in (see README for the design).
// One pass over the raw bytes, one open-addressing Int32Array table of [hash, offset, len, count]
// records, exact byte compare whenever hash and length match, then a top-10 insertion select.
'use strict';
const fs = require('fs');
// Each test is one short process on 1 CPU: TurboFan's background compiles cost more CPU than
// they save, so stay on the Sparkplug/Maglev tiers (measured: ~30-45% less cold CPU).
require('v8').setFlagsFromString('--no-turbofan');

// Long-word regime test: 269 sparse probes (every 61st byte of the first 16 KB) counting
// whitespace hits. 61 is odd, so periodic short words like "q q q" cannot alias to 0 hits.
// Measured hits: kit practice 57, f01-f09 30-96, f10 5. Native at <= 12 gives ~2.5x margin.
function longRegime(buf) {
  if (buf.length < 16384) return false; // small files never take the native path
  let w = 0;
  for (let i = 0; i < 16384; i += 61) if (buf[i] <= 32) w++;
  return w <= 12;
}

// Long words: native latin1 split + Map with exact string keys beats the per-byte JS hash loop.
function native(buf) {
  const m = new Map();
  for (const w of buf.toString('latin1').split(/[ \t\r\n]+/)) if (w !== '') m.set(w, (m.get(w) | 0) + 1);
  return pick(m);
}

// Bounded top-10 over the Map (count desc, then lex asc). String `<` compares UTF-16 code
// units, which equals byte order for latin1 text, so ties break exactly like `less`.
function pick(m) {
  const tw = [], tc = [];
  let min = 1;
  for (const [w, c] of m) {
    if (c < min) continue;
    let j = tc.length;
    if (j === 10) { if (c === tc[9] && !(w < tw[9])) continue; tc.pop(); tw.pop(); j = 9; }
    while (j > 0 && (c > tc[j - 1] || (c === tc[j - 1] && w < tw[j - 1]))) j--;
    tc.splice(j, 0, c); tw.splice(j, 0, w); min = tc.length === 10 ? tc[9] : 1;
  }
  let out = '';
  for (let j = 0; j < tc.length; j++) out += tw[j] + ' ' + tc[j] + '\n';
  return out;
}

function run(buf) {
  const n = buf.length;
  // Presize to about one slot per 32 input bytes (2^12..2^20 slots); grows at load 1/2.
  let size = 1 << 12;
  while (size < 1 << 20 && size < n >> 5) size *= 2;
  let T = new Int32Array(size * 4), used = 0, pm = size * 4 - 1;
  let i = 0;
  while (i < n) {
    let c = buf[i++];
    if (c <= 32) continue; // input is only a-z (97..122) and space/tab/LF/CR
    const s = i - 1;
    let h = c;
    while (i < n && (c = buf[i]) > 32) { h = (Math.imul(h, 31) + c) | 0; i++; }
    const len = i - s;
    // Finalizer spreads the mult-31 hash; the hash only picks a slot, it never decides equality.
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
    let p = (h << 2) & pm;
    for (;;) {
      const l = T[p + 2]; // len 0 marks an empty slot (words have len >= 1)
      if (l === 0) {
        T[p] = h; T[p + 1] = s; T[p + 2] = len; T[p + 3] = 1;
        if (++used * 2 > size) { size *= 2; pm = size * 4 - 1; T = grow(T, pm); }
        break;
      }
      // Same hash and length is only a hint: the bytes must match exactly (collision pairs exist).
      if (T[p] === h && l === len && same(buf, T[p + 1], s, len)) { T[p + 3]++; break; }
      p = (p + 4) & pm;
    }
  }
  return select(buf, T);
}

// Rehash all records into a table twice the size (pm = new length - 1).
function grow(old, pm) {
  const T = new Int32Array(pm + 1);
  for (let r = 0; r < old.length; r += 4) {
    if (old[r + 2] === 0) continue;
    let p = (old[r] << 2) & pm;
    while (T[p + 2] !== 0) p = (p + 4) & pm;
    T[p] = old[r]; T[p + 1] = old[r + 1]; T[p + 2] = old[r + 2]; T[p + 3] = old[r + 3];
  }
  return T;
}

// Exact equality of two equal-length words in buf; long words use the native memcmp.
function same(buf, a, b, len) {
  if (len > 32) return buf.compare(buf, a, a + len, b, b + len) === 0;
  for (let x = 0; x < len; x++) if (buf[a + x] !== buf[b + x]) return false;
  return true;
}

// Byte-lexicographic "a before b"; a proper prefix comes first (ab < aba < abb < b).
function less(buf, a, al, b, bl) {
  const m = al < bl ? al : bl;
  for (let x = 0; x < m; x++) { const p = buf[a + x], q = buf[b + x]; if (p !== q) return p < q; }
  return al < bl;
}

// Keep a sorted top-10 (count desc, then lex asc). Once full, anything below the 10th count
// is skipped with one compare; a tie with the 10th enters only if it sorts before it.
function select(buf, T) {
  const tc = [], to = [], tl = [];
  let min = 1;
  for (let r = 0; r < T.length; r += 4) {
    const c = T[r + 3];
    if (c < min) continue;
    const o = T[r + 1], l = T[r + 2];
    let j = tc.length;
    if (j === 10) {
      if (c === tc[9] && !less(buf, o, l, to[9], tl[9])) continue;
      tc.pop(); to.pop(); tl.pop(); j = 9;
    }
    while (j > 0 && (c > tc[j - 1] || (c === tc[j - 1] && less(buf, o, l, to[j - 1], tl[j - 1])))) j--;
    tc.splice(j, 0, c); to.splice(j, 0, o); tl.splice(j, 0, l);
    min = tc.length === 10 ? tc[9] : 1;
  }
  let out = '';
  for (let j = 0; j < tc.length; j++) out += buf.toString('latin1', to[j], to[j] + tl[j]) + ' ' + tc[j] + '\n';
  return out;
}

// The only file in /input is <id>.in; write /output/<id>.out. Long-word inputs take the native path.
const name = fs.readdirSync('/input')[0];
const input = fs.readFileSync('/input/' + name);
fs.writeFileSync('/output/' + name.slice(0, -3) + '.out', longRegime(input) ? native(input) : run(input));
