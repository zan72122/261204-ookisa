// おと（ぜんぶ その場で つくる。ファイルなし）
let ac = null, master = null, comp = null;
let muted = false;
const last = {};

export function unlock() {
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(comp); comp.connect(ac.destination);
    }
    if (ac.state !== 'running') ac.resume();
  } catch (e) { /* おとが なくても あそべる */ }
}
export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.9;
  if (m && window.speechSynthesis) window.speechSynthesis.cancel();
}
export function isMuted() { return muted; }

function ok(name, gap) {
  if (!ac || muted || ac.state !== 'running') return false;
  if (name) {
    const now = ac.currentTime;
    if (last[name] && now - last[name] < gap) return false;
    last[name] = now;
  }
  return true;
}

export function tone(f, dur, o) {
  if (!ok()) return;
  o = o || {};
  const t0 = ac.currentTime + (o.delay || 0);
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(f, t0);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(o.f2, 1), t0 + dur * (o.bend || 1));
  if (o.vib) {
    const l = ac.createOscillator(), lg = ac.createGain();
    l.frequency.value = o.vib; lg.gain.value = f * (o.vibAmt || 0.03);
    l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + dur + 0.05);
  }
  const vol = o.vol == null ? 0.2 : o.vol, a = o.a || 0.006;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + a);
  if (o.hold) g.gain.setValueAtTime(vol, t0 + dur * o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

let noiseBuf = null;
export function noise(dur, o) {
  if (!ok()) return;
  o = o || {};
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ac.currentTime + (o.delay || 0);
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const fl = ac.createBiquadFilter();
  fl.type = o.type || 'lowpass'; fl.Q.value = o.q || 0.8;
  fl.frequency.setValueAtTime(o.f || 1200, t0);
  if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
  const g = ac.createGain();
  const vol = o.vol == null ? 0.2 : o.vol, a = o.a || 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + a);
  if (o.hold) g.gain.setValueAtTime(vol, t0 + dur * o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(fl); fl.connect(g); g.connect(master);
  src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
}

const PENTA = [0, 2, 4, 7, 9];
function noteHz(i) { return 261.63 * Math.pow(2, (Math.floor(i / 5) * 12 + PENTA[i % 5]) / 12); }

export const sfx = {
  // えらんだ とき
  pick() { tone(520, 0.12, { f2: 880, vol: 0.25, type: 'triangle' }); tone(1040, 0.18, { delay: 0.07, vol: 0.12 }); },
  tap() { tone(700, 0.06, { f2: 500, vol: 0.12, type: 'triangle' }); },
  // つみあがる おと（i ばんめ / ぜんぶで n）
  count(i, n) {
    if (!ok('count', 0.035)) return;
    const idx = n <= 15 ? i : Math.floor((i / Math.max(1, n - 1)) * 14);
    const f = noteHz(idx);
    tone(f, 0.22, { vol: 0.2, type: 'sine' });
    tone(f * 4, 0.07, { vol: 0.04, type: 'sine' });
    tone(f * 0.5, 0.1, { vol: 0.07, type: 'triangle' });
  },
  pop() { tone(300, 0.09, { f2: 900, vol: 0.18, type: 'sine' }); },
  fanfare() {
    [0, 2, 4, 7].forEach((k, i) => tone(noteHz(5 + k), 0.3, { delay: i * 0.09, vol: 0.18, type: 'triangle' }));
    tone(noteHz(14), 0.7, { delay: 0.38, vol: 0.2, type: 'triangle', vib: 6 });
    for (let i = 0; i < 6; i++) tone(2000 + Math.random() * 2500, 0.15, { delay: 0.4 + i * 0.06, vol: 0.05 });
  },
  sparkle() { for (let i = 0; i < 4; i++) tone(1800 + Math.random() * 2600, 0.14, { delay: i * 0.05, vol: 0.05 }); },
  // まほうが きれる
  magicOff() {
    tone(900, 0.5, { f2: 140, vol: 0.2, type: 'triangle' });
    noise(0.25, { delay: 0.42, f: 900, f2: 200, vol: 0.2 });
  },
  magicOn() {
    tone(200, 0.45, { f2: 1200, vol: 0.18, type: 'triangle' });
    for (let i = 0; i < 6; i++) tone(1500 + i * 300, 0.16, { delay: 0.25 + i * 0.05, vol: 0.06 });
  },
  yawn() { tone(520, 0.7, { f2: 260, vol: 0.14, type: 'sine', vib: 5, vibAmt: 0.02 }); },
  creak() { if (ok('creak', 0.25)) tone(140 + Math.random() * 60, 0.3, { f2: 110, vol: 0.1, type: 'sawtooth', vib: 14, vibAmt: 0.08 }); },
  thud(v) {
    if (!ok('thud', 0.045)) return;
    v = Math.min(1, v == null ? 0.6 : v);
    tone(110 + Math.random() * 40, 0.16, { f2: 50, vol: 0.32 * v, type: 'sine' });
    noise(0.1, { f: 500, f2: 120, vol: 0.2 * v });
  },
  bigThud() {
    tone(80, 0.5, { f2: 35, vol: 0.5, type: 'sine' });
    noise(0.45, { f: 400, f2: 60, vol: 0.4 });
  },
  boing() { if (ok('boing', 0.07)) tone(180 + Math.random() * 80, 0.28, { f2: 520, bend: 0.5, vol: 0.16, type: 'sine', vib: 22, vibAmt: 0.06 }); },
  bounce() { if (ok('bounce', 0.05)) tone(260 + Math.random() * 160, 0.12, { f2: 480, vol: 0.14, type: 'sine' }); },
  squish() {
    if (!ok('squish', 0.08)) return;
    tone(240, 0.18, { f2: 90, vol: 0.2, type: 'sine' });
    noise(0.12, { f: 1800, f2: 400, vol: 0.06, type: 'bandpass', q: 2 });
  },
  splash(v) {
    if (!ok('splash', 0.08)) return;
    v = v == null ? 1 : v;
    noise(0.6 * (0.5 + v * 0.5), { f: 3500, f2: 500, vol: 0.3 * v, type: 'bandpass', q: 0.7, a: 0.01 });
    noise(0.25, { f: 700, f2: 200, vol: 0.2 * v });
    tone(500, 0.12, { f2: 180, vol: 0.08 * v });
  },
  drip() { if (ok('drip', 0.06)) tone(900 + Math.random() * 600, 0.07, { f2: 1800, vol: 0.07 }); },
  angry() {
    if (!ok('angry', 0.3)) return;
    tone(330, 0.11, { f2: 300, vol: 0.13, type: 'square' });
    tone(330, 0.13, { f2: 280, vol: 0.13, type: 'square', delay: 0.15 });
  },
  giggle() {
    if (!ok('giggle', 0.25)) return;
    for (let i = 0; i < 4; i++) tone(700 + i * 90 + Math.random() * 60, 0.09, { f2: 900 + i * 90, delay: i * 0.09, vol: 0.1, type: 'triangle' });
  },
  scared() { if (ok('scared', 0.3)) tone(600, 0.35, { f2: 1100, vol: 0.1, type: 'triangle', vib: 18, vibAmt: 0.04 }); },
  honk() {
    if (!ok('honk', 0.25)) return;
    tone(440, 0.14, { vol: 0.12, type: 'square', hold: 0.8 }); tone(554, 0.14, { vol: 0.1, type: 'square', hold: 0.8 });
    tone(440, 0.22, { vol: 0.12, type: 'square', delay: 0.2, hold: 0.8 }); tone(554, 0.22, { vol: 0.1, type: 'square', delay: 0.2, hold: 0.8 });
  },
  vroom() { if (ok('vroom', 0.2)) { tone(90, 0.7, { f2: 260, vol: 0.14, type: 'sawtooth' }); noise(0.6, { f: 300, f2: 900, vol: 0.06 }); } },
  whoosh() { if (ok('whoosh', 0.1)) noise(0.4, { f: 400, f2: 3000, vol: 0.14, type: 'bandpass', q: 1.2, a: 0.08 }); },
  zoom() { if (ok('zoom', 0.3)) { tone(300, 0.6, { f2: 1600, vol: 0.12, type: 'sawtooth' }); noise(0.6, { f: 800, f2: 5000, vol: 0.12, type: 'bandpass', a: 0.1 }); } },
  rocket() { noise(2.2, { f: 200, f2: 1800, vol: 0.4, a: 0.3, hold: 0.6 }); tone(60, 2.2, { f2: 180, vol: 0.2, type: 'sawtooth', a: 0.3 }); },
  balloonPop() { if (ok('bpop', 0.04)) { noise(0.08, { f: 4000, vol: 0.35, type: 'highpass' }); tone(500, 0.06, { f2: 120, vol: 0.2, type: 'square' }); } },
  slideDown() { tone(1200, 0.7, { f2: 180, vol: 0.14, type: 'sine' }); },
  slideUp() { tone(200, 0.5, { f2: 1300, vol: 0.14, type: 'sine' }); },
  meow() { if (ok('meow', 0.3)) tone(620, 0.4, { f2: 880, bend: 0.4, vol: 0.13, type: 'triangle', vib: 7, vibAmt: 0.03 }); },
  bark() { if (ok('bark', 0.2)) { tone(420, 0.09, { f2: 300, vol: 0.18, type: 'sawtooth' }); tone(440, 0.11, { f2: 280, vol: 0.18, type: 'sawtooth', delay: 0.16 }); } },
  trumpet() { if (ok('trumpet', 0.5)) { tone(330, 0.55, { f2: 620, bend: 0.3, vol: 0.14, type: 'sawtooth', vib: 12, vibAmt: 0.04 }); tone(660, 0.5, { f2: 1240, bend: 0.3, vol: 0.05, type: 'square' }); } },
  roar() { if (ok('roar', 0.6)) { tone(160, 0.7, { f2: 90, vol: 0.2, type: 'sawtooth', vib: 26, vibAmt: 0.12 }); noise(0.6, { f: 500, f2: 200, vol: 0.12 }); } },
  voice(kind) {
    switch (kind) {
      case 'cat': return this.meow();
      case 'dog': return this.bark();
      case 'elephant': return this.trumpet();
      case 'dino': return this.roar();
      case 'car': case 'bus': return this.honk();
      case 'train': return this.zoom();
      case 'girl': if (ok('vgirl', 0.2)) tone(880, 0.16, { f2: 1100, vol: 0.12, type: 'triangle' }); return;
      case 'man': if (ok('vman', 0.2)) tone(330, 0.18, { f2: 400, vol: 0.14, type: 'triangle' }); return;
      default: return this.pop();
    }
  },
  munch() { if (ok('munch', 0.12)) { noise(0.07, { f: 1500, vol: 0.2, type: 'bandpass', q: 3 }); noise(0.07, { f: 1200, vol: 0.2, type: 'bandpass', q: 3, delay: 0.13 }); } },
  ding() { tone(1320, 0.6, { vol: 0.16 }); tone(1980, 0.5, { vol: 0.07, delay: 0.02 }); },
  chime() { [0, 4, 7, 12].forEach((k, i) => tone(660 * Math.pow(2, k / 12), 0.5, { delay: i * 0.07, vol: 0.1 })); },
  wind() { noise(1.6, { f: 300, f2: 1400, vol: 0.14, type: 'bandpass', q: 0.6, a: 0.5 }); },
  tweet() { if (ok('tweet', 0.2)) { tone(2400, 0.08, { f2: 3200, vol: 0.08 }); tone(2800, 0.08, { f2: 3600, vol: 0.08, delay: 0.1 }); } },
  snore() { tone(120, 0.5, { f2: 90, vol: 0.05, type: 'sawtooth', vib: 30, vibAmt: 0.1 }); },
  crack() { noise(0.18, { f: 2500, f2: 300, vol: 0.2, type: 'bandpass', q: 1.5 }); },
};

// ---- よみあげ（にほんご） ----
let voiceJa = null;
function findVoice() {
  if (!window.speechSynthesis) return;
  const vs = window.speechSynthesis.getVoices();
  voiceJa = vs.find((v) => /ja[-_]JP/i.test(v.lang) && /Kyoko|O-?ren|Hattori|Google|Nanami|Haruka/i.test(v.name)) ||
    vs.find((v) => /^ja/i.test(v.lang)) || null;
}
if (typeof window !== 'undefined' && window.speechSynthesis) {
  findVoice();
  window.speechSynthesis.onvoiceschanged = findVoice;
}
export function say(text, o) {
  try {
    if (muted || !window.speechSynthesis) return;
    o = o || {};
    if (!o.queue) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    if (voiceJa) u.voice = voiceJa;
    u.rate = o.rate || 1.05; u.pitch = o.pitch || 1.25; u.volume = 1;
    window.speechSynthesis.speak(u);
  } catch (e) { /* なくても だいじょうぶ */ }
}
