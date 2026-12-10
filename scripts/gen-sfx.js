/* eslint-disable */
// Synthesizes the game's sound effects + a looping music track as 16-bit mono WAVs.
// Usage: node scripts/gen-sfx.js
const fs = require('fs');
const path = require('path');

const SR = 22050;
const OUT = path.join(__dirname, '..', 'assets', 'sfx');
fs.mkdirSync(OUT, { recursive: true });

function writeWav(name, samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(OUT, name + '.wav'), Buffer.concat([h, data]));
}

const buf = (sec) => new Float32Array(Math.floor(sec * SR));
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

/** add a tone with freq sweep f0->f1, ADSR-ish envelope */
function tone(out, start, dur, f0, f1, vol = 0.5, shape = 'sine', attack = 0.005) {
  const s0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  let ph = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / n;
    const f = f0 + (f1 - f0) * t;
    ph += (2 * Math.PI * f) / SR;
    let v;
    if (shape === 'square') v = Math.sign(Math.sin(ph)) * 0.5;
    else if (shape === 'tri') v = (2 / Math.PI) * Math.asin(Math.sin(ph));
    else v = Math.sin(ph) + 0.25 * Math.sin(2 * ph);
    const a = Math.min(1, i / (attack * SR));
    const env = a * Math.pow(1 - t, 2);
    out[s0 + i] += v * env * vol;
  }
}

function noise(out, start, dur, vol = 0.3) {
  const s0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    out[s0 + i] += (Math.random() * 2 - 1) * vol * Math.pow(1 - i / n, 3);
  }
}

// --- effects ---
let b;
b = buf(0.18); tone(b, 0, 0.18, 520, 900, 0.5); writeWav('swap', b);
b = buf(0.3); tone(b, 0, 0.12, midi(76), midi(76), 0.45); tone(b, 0.08, 0.2, midi(83), midi(83), 0.45); writeWav('match', b);
b = buf(0.6); [72, 76, 79, 84].forEach((n, i) => tone(b, i * 0.07, 0.35, midi(n), midi(n + 12), 0.35, 'tri')); noise(b, 0, 0.25, 0.15); writeWav('special', b);
b = buf(0.5); [79, 83, 86, 91].forEach((n, i) => tone(b, i * 0.06, 0.3, midi(n), midi(n), 0.35)); writeWav('combo', b);
b = buf(1.4); [[72, 0], [76, 0.15], [79, 0.3], [84, 0.45], [79, 0.65], [84, 0.8]].forEach(([n, t]) => tone(b, t, n === 84 && t > 0.7 ? 0.6 : 0.3, midi(n), midi(n), 0.4, 'tri')); writeWav('win', b);
b = buf(1.1); [[67, 0], [64, 0.25], [60, 0.5]].forEach(([n, t]) => tone(b, t, 0.5, midi(n), midi(n) * 0.97, 0.4, 'tri')); writeWav('lose', b);
b = buf(0.22); tone(b, 0, 0.1, 300, 220, 0.4, 'square'); tone(b, 0.1, 0.12, 260, 180, 0.4, 'square'); writeWav('invalid', b);
b = buf(0.08); tone(b, 0, 0.08, 1200, 900, 0.35); writeWav('tap', b);
b = buf(0.35); tone(b, 0, 0.08, midi(88), midi(88), 0.35); tone(b, 0.07, 0.28, midi(93), midi(93), 0.35); writeWav('coin', b);

// --- music: 8-bar cheerful loop (C - Am - F - G), 112 bpm ---
const bpm = 112;
const beat = 60 / bpm;
const bars = 8;
const m = buf(bars * 4 * beat);
const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
const melody = [76, 79, 81, 79, 76, 74, 72, 74, 72, 76, 77, 76, 74, 72, 71, 74];
for (let bar = 0; bar < bars; bar++) {
  const ch = chords[bar % 4];
  const t0 = bar * 4 * beat;
  tone(m, t0, beat * 1.8, midi(ch[0] - 24), midi(ch[0] - 24), 0.22, 'tri', 0.01);
  tone(m, t0 + 2 * beat, beat * 1.8, midi(ch[0] - 12 - 12), midi(ch[0] - 24), 0.18, 'tri', 0.01);
  for (let k = 0; k < 8; k++) {
    const n = ch[k % 3] + (k >= 4 ? 12 : 0);
    tone(m, t0 + k * beat * 0.5, beat * 0.45, midi(n), midi(n), 0.06, 'sine', 0.005);
  }
  for (let k = 0; k < 2; k++) {
    const n = melody[(bar * 2 + k) % melody.length];
    tone(m, t0 + k * 2 * beat, beat * 1.6, midi(n), midi(n), 0.1, 'tri', 0.02);
  }
}
writeWav('music', m);
console.log('Wrote sfx to', OUT);
