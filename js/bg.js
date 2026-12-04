// はいけい（そら・くも・じめん）。ズームに あわせて ようすが かわる
import { clamp, lerp, hash, TAU } from './util.js';

function mix(a, b, k) {
  return `rgb(${Math.round(lerp(a[0], b[0], k))},${Math.round(lerp(a[1], b[1], k))},${Math.round(lerp(a[2], b[2], k))})`;
}

function cloud(c, x, y, s) {
  c.beginPath();
  c.arc(x - s * 0.5, y, s * 0.32, 0, TAU);
  c.arc(x - s * 0.12, y - s * 0.2, s * 0.4, 0, TAU);
  c.arc(x + s * 0.32, y - s * 0.05, s * 0.34, 0, TAU);
  c.arc(x + s * 0.02, y + s * 0.08, s * 0.36, 0, TAU);
  c.fill();
}

export function drawBg(c, cam, t) {
  const { vw, vh, z } = cam;
  const Hm = vh / z;
  const k = clamp(Math.log10(Math.max(Hm, 1e-6) / 30) / 3.6, 0, 1);
  // そら
  const g = c.createLinearGradient(0, 0, 0, vh);
  g.addColorStop(0, mix([122, 205, 255], [24, 38, 110], k));
  g.addColorStop(1, mix([226, 246, 255], [150, 196, 255], k));
  c.fillStyle = g;
  c.fillRect(0, 0, vw, vh);
  // ほし
  if (k > 0.6) {
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 50; i++) {
      c.globalAlpha = (k - 0.6) * 2.2 * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)));
      c.beginPath(); c.arc(hash(i) * vw, hash(i + 99) * vh * 0.6, 1 + hash(i + 7) * 1.6, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  const hy = cam.sy(0);
  // くも（いろいろな スケール）
  c.fillStyle = '#ffffff';
  for (let o = 0; o <= 5; o++) {
    const s = Math.pow(10, o) * 1.5;        // くもの おおきさ（m）
    const px = s * z;
    if (px < 26 || px > 1500) continue;
    const a = clamp((px - 26) / 60, 0, 1) * clamp((1500 - px) / 700, 0, 1) * 0.8;
    if (a <= 0.01) continue;
    c.globalAlpha = a;
    const sp = s * 3.1;
    const i0 = Math.floor(cam.wx(-px) / sp), i1 = Math.ceil(cam.wx(vw + px) / sp);
    for (let i = i0; i <= i1; i++) {
      const hx = hash(i * 31 + o * 977);
      const wx = (i + hx * 0.7) * sp + t * s * 0.01;
      const wy = -s * (2.3 + hash(i * 17 + o * 13) * 3.2);
      const y = cam.sy(wy);
      if (y < -px || y > hy - px * 0.3) continue;
      cloud(c, cam.sx(wx), y, px * (0.7 + hash(i + o) * 0.6));
    }
  }
  c.globalAlpha = 1;
  // とおくの やま
  if (hy > 0 && hy < vh + 200) {
    c.globalAlpha = 0.55 * (1 - k * 0.5);
    c.fillStyle = mix([178, 226, 190], [150, 190, 220], k);
    c.beginPath(); c.moveTo(0, hy);
    for (let x = 0; x <= vw; x += 40) {
      const wx = cam.wx(x) * z * 0.25 + x * 0.75; // ゆっくり うごく
      c.lineTo(x, hy - 16 - 14 * Math.sin(wx * 0.006) - 9 * Math.sin(wx * 0.017 + 1));
    }
    c.lineTo(vw, hy); c.closePath(); c.fill();
    c.globalAlpha = 1;
  }
  // じめん
  if (hy < vh) {
    const top = Math.max(hy, 0);
    const gg = c.createLinearGradient(0, top, 0, vh);
    gg.addColorStop(0, '#b9e88f');
    gg.addColorStop(1, '#8fd47a');
    c.fillStyle = gg;
    c.fillRect(0, top, vw, vh - top);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(0, top, vw, 2);
    // くさ・はな・いし（いろいろな スケール）
    for (let o = -4; o <= 5; o++) {
      const s = Math.pow(10, o);
      const px = s * z * 0.16;
      if (px < 4 || px > 70) continue;
      const a = clamp((px - 4) / 6, 0, 1) * clamp((70 - px) / 30, 0, 1);
      const sp = s * 0.9;
      const i0 = Math.floor(cam.wx(-40) / sp), i1 = Math.ceil(cam.wx(vw + 40) / sp);
      if (i1 - i0 > 400) continue;
      for (let i = i0; i <= i1; i++) {
        const h1 = hash(i * 13 + o * 101), h2 = hash(i * 7 + o * 55 + 3);
        const wx = (i + h1 * 0.8) * sp;
        const dz = (0.15 + h2 * 3.2) * s;        // おくゆき
        const x = cam.sx(wx), y = hy + dz * 0.5 * z;
        if (y > vh + 20) continue;
        const kind = Math.floor(h1 * 10);
        c.globalAlpha = a * 0.85;
        if (kind < 6) { // くさ
          c.strokeStyle = '#6fbf5a'; c.lineWidth = Math.max(1.5, px * 0.14); c.lineCap = 'round';
          c.beginPath();
          c.moveTo(x, y); c.lineTo(x - px * 0.3, y - px * 0.6);
          c.moveTo(x, y); c.lineTo(x, y - px * 0.85);
          c.moveTo(x, y); c.lineTo(x + px * 0.32, y - px * 0.55);
          c.stroke();
        } else if (kind < 8) { // はな
          c.fillStyle = ['#ffffff', '#ffd1e3', '#fff3a3'][Math.floor(h2 * 3)];
          for (let q = 0; q < 5; q++) { c.beginPath(); c.arc(x + Math.cos(q * 1.257) * px * 0.22, y - px * 0.4 + Math.sin(q * 1.257) * px * 0.22, px * 0.16, 0, TAU); c.fill(); }
          c.fillStyle = '#ffc93c'; c.beginPath(); c.arc(x, y - px * 0.4, px * 0.13, 0, TAU); c.fill();
        } else { // いし
          c.fillStyle = '#c9d6c2';
          c.beginPath(); c.ellipse(x, y - px * 0.12, px * 0.36, px * 0.2, 0, 0, TAU); c.fill();
        }
      }
    }
    c.globalAlpha = 1;
  }
}
