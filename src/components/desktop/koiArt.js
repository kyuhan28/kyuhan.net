const KOI = { ballIn: 0.1, ballFull: 0.95, emerge: 1.35, emergeEnd: 3.9, ringStart: 3.2, ringEnd: 4.6, tiltIn: 3.0, tiltDone: 5.4 };
const BALL = 0.24;
const SPREAD = 0.08;
const TAIL = { s0: 0.6, s1: 0.93, r0: 0.9, r1: 1.2 }, FIN = { s: 0.3, r0: 0.9, r1: 1.2 }, HEAD_S = 0.22;
const FISH_GLYPHS = 'xoXO0#%&@$*+=8xo#%';
const BG_GLYPHS = "..::;;,,''--..::~~++==**xxoovvcc^^..::;;##%%&@$";
const SPIN = 0.42;
const TAU = Math.PI * 2;
const CAMERA = 3.6;
const LIGHT = (() => { const v = [-0.45, 0.6, 0.66], m = Math.hypot(...v); return v.map((x) => x / m); })();
const HALF = (() => { const v = [LIGHT[0], LIGHT[1], LIGHT[2] + 1], m = Math.hypot(...v); return v.map((x) => x / m); })();
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const noise = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };
const PAL = { white: [252, 246, 234], whiteShade: [92, 100, 128], whiteRim: [255, 214, 170], whiteFin: [244, 160, 104], blue: [62, 128, 255], blueShade: [8, 22, 78], blueRim: [130, 225, 255], blueFin: [150, 205, 255], ring: [110, 190, 255], water: [70, 110, 160] };
const easeOutBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);

function koiShape(x, y) {
  const r = Math.hypot(x, y), d1 = Math.hypot(x, y - 0.5), d2 = Math.hypot(x, y + 0.5);
  const phi = Math.atan2(y, x), s = clamp((Math.PI / 2 - phi) / Math.PI);
  if (r <= 0.97) {
    if (!(d1 < 0.5 || (x > 0 && d2 >= 0.5))) return null;
    const head = d1 < 0.5, dS = x <= 0 ? Math.abs(d1 - 0.5) : Math.abs(d2 - 0.5), gap = 0.32 + 0.03 * s;
    if (dS < gap && (!head || x <= 0)) return null;
    const toRim = 0.97 - r, toCurve = dS - gap;
    return { part: 1, s: head ? 0 : s, depth: clamp(Math.min(toRim, head && x > 0 ? 9 : toCurve) / 0.22) };
  }
  return null;
}

const N = 400, SPAN = 1.32;
function blur(src, rad) {
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N), w = 2 * rad + 1;
  for (let y = 0; y < N; y++) { let acc = 0; for (let x = -rad; x <= rad; x++) acc += src[y * N + Math.min(N - 1, Math.max(0, x))];
    for (let x = 0; x < N; x++) { tmp[y * N + x] = acc / w; acc += src[y * N + Math.min(N - 1, x + rad + 1)] - src[y * N + Math.max(0, x - rad)]; } }
  for (let x = 0; x < N; x++) { let acc = 0; for (let y = -rad; y <= rad; y++) acc += tmp[Math.min(N - 1, Math.max(0, y)) * N + x];
    for (let y = 0; y < N; y++) { out[y * N + x] = acc / w; acc += tmp[Math.min(N - 1, y + rad + 1) * N + x] - tmp[Math.max(0, y - rad) * N + x]; } }
  return out;
}

function buildFish() {
  const body = new Float32Array(N * N), fin = new Float32Array(N * N), tail = new Float32Array(N * N), height = new Float32Array(N * N), s = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 * SPAN - SPAN, y = SPAN - (j / (N - 1)) * 2 * SPAN, g = koiShape(x, y), k = j * N + i;
    if (!g) { s[k] = 1; continue; }
    if (g.part === 1) { body[k] = 1; height[k] = 0.2 * (1 - Math.pow(1 - g.depth, 2.2)); } else if (g.part === 2) fin[k] = 1; else tail[k] = 1;
    s[k] = g.s;
  }
  const b = blur(body, 2), f = blur(fin, 2), tl = blur(tail, 2), h = blur(height, 3), nx = new Float32Array(N * N), ny = new Float32Array(N * N);
  const step = (2 * SPAN) / (N - 1);
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const k = j * N + i, dx = (h[k + 1] - h[k - 1]) / (2 * step), dy = (h[k - N] - h[k + N]) / (2 * step), m = Math.hypot(dx, dy, 1);
    nx[k] = -dx / m; ny[k] = -dy / m;
  }
  return { b, f, tl, nx, ny, s };
}

function sample(F, x, y) {
  const fx = ((x + SPAN) / (2 * SPAN)) * (N - 1), fy = ((SPAN - y) / (2 * SPAN)) * (N - 1);
  if (fx < 0 || fy < 0 || fx >= N - 1 || fy >= N - 1) return null;
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * N + i;
  const lerp = (a) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + N] * (1 - u) + a[k + N + 1] * u) * v;
  const body = lerp(F.b), fin = lerp(F.f), tail = lerp(F.tl);
  if (body + fin + tail < 0.004) return null;
  return { body, fin, tail, nx: lerp(F.nx), ny: lerp(F.ny), s: F.s[Math.round(fy) * N + Math.round(fx)] };
}

export function createKoi() {
  const fish = buildFish();
  let W = 0, H = 0, cw = 6, ch = 10, cols = 0, rows = 0, R = 0, glyph = [];
  function layout(w, h, cellW, cellH) {
    W = w; H = h; cw = cellW; ch = cellH; cols = Math.floor(W / cw); rows = Math.floor(H / ch); R = Math.min(W, H) * 0.32;
  }
  function draw(ctx, t, clock) {
    const c = clock;
    const x0 = (W - cols * cw) / 2, y0 = (H - rows * ch) / 2;
    const put = (i, j, k, col, b) => {
      if (b <= 0.02) return;
      ctx.fillStyle = `rgb(${Math.min(255, col[0] * b) | 0},${Math.min(255, col[1] * b) | 0},${Math.min(255, col[2] * b) | 0})`;
      ctx.fillText(k, x0 + i * cw, y0 + j * ch);
    };
    const fishGlyph = (i, j) => FISH_GLYPHS[Math.floor(noise(i * 1.31, j * 2.17) * FISH_GLYPHS.length)];
    const bgGlyph = (i, j) => BG_GLYPHS[Math.floor(noise(i * 0.73, j * 1.91) * BG_GLYPHS.length)];
    const bgOn = (i, j) => noise(i * 2.3 + 7, j * 1.1 + 3) > 0.33;
    const ballGrow = easeOutBack(clamp((c - KOI.ballIn) / (KOI.ballFull - KOI.ballIn)));
    const ballFade = 1 - smooth(KOI.emerge, KOI.emerge + 0.9, c), breathe = 1 + 0.035 * Math.sin(c * 5.5) * smooth(KOI.ballFull, KOI.ballFull + 0.2, c);
    const ballR = BALL * Math.max(0, ballGrow) * breathe, swirl = c * 1.6;
    const emerging = c > KOI.emerge, e = easeOutCubic(clamp((c - KOI.emerge) / (KOI.emergeEnd - KOI.emerge)));
    const k = BALL * 0.9 + (1 - BALL * 0.9) * e, G = 0.16 + 0.84 * easeOutCubic(clamp((c - KOI.emerge - 0.1) / (KOI.emergeEnd - KOI.emerge - 0.3)));
    const sp = SPREAD * e;
    const fade = smooth(KOI.emerge, KOI.emerge + 0.8, c), roam = smooth(KOI.emergeEnd, KOI.emergeEnd + 3, c);
    const spin = SPIN * (c - 4) + (1 - e) * 1.25 * Math.PI, cS = Math.cos(spin), sS = Math.sin(spin);
    const shX = 0.07, shY = -0.1;
    const lean = smooth(KOI.tiltIn, KOI.tiltDone, c);
    const tilt = lean * (0.34 + 0.07 * Math.sin(t * 0.23)), yaw = lean * 0.13 * Math.sin(t * 0.17 + 0.6);
    const cT = Math.cos(tilt), sT = Math.sin(tilt), cY = Math.cos(yaw), sY = Math.sin(yaw);
    const lift = 0.46 * cT * (CAMERA / (CAMERA - (1.24 + sp) * sT * cY) - CAMERA / (CAMERA + (1.24 + sp) * sT * cY));
    const ox = W / 2 + roam * (Math.sin(t * 0.21) * 0.05 + Math.sin(t * 0.07 + 2) * 0.025) * R;
    const oy = H / 2 + lift * R + roam * (Math.sin(t * 0.17 + 1) * 0.035 + Math.cos(t * 0.05) * 0.02) * R;
    const glintPhase = ((c - KOI.emergeEnd) % 6.5) / 1.8, glintOn = c > KOI.emergeEnd && glintPhase < 1, gp = -1.5 + 3 * glintPhase;
    const reveal = smooth(KOI.ringStart, KOI.ringEnd, c), ringSpin = -0.05 * t, dawn = smooth(0, 0.8, c);
    const fishAt = (lx, ly, f) => {
      const r = Math.hypot(lx, ly), angled = G < 0.999 || (r > 0.66 && r < 1.5);
      const phi = angled ? Math.atan2(ly, lx) : 0;
      let s = angled ? (Math.PI / 2 - phi) / Math.PI : 0;
      if (s < -0.5) s += 2;
      let s1 = s, mx = lx, my = ly, rot = 0;
      if (s > HEAD_S && G < 0.999) {
        s1 = HEAD_S + (s - HEAD_S) / G;
        const p1 = Math.PI / 2 - s1 * Math.PI;
        rot = phi - p1; mx = r * Math.cos(p1); my = r * Math.sin(p1);
      }
      let hit = null;
      if (s1 < 1 && r < 1) {
        const g = sample(fish, mx, my);
        if (g && g.body > 0.01) { const cr = Math.cos(rot), sr = Math.sin(rot); hit = { cov: g.body, kind: 'body', nx: g.nx * cr - g.ny * sr, ny: g.nx * sr + g.ny * cr, s: angled ? s1 : g.s }; }
      }
      if (angled && s1 > TAIL.s0 && s1 < TAIL.s1 + 0.03) {
        const u = (s1 - TAIL.s0) / (TAIL.s1 - TAIL.s0);
        const wave = Math.sin(t * 3.6 + f * Math.PI - u * 3.2), wag = 0.11 * wave * Math.pow(u, 1.25);
        const centre = TAIL.r0 + (TAIL.r1 - TAIL.r0) * Math.pow(u, 1.4) + wag;
        const half = 0.035 + 0.25 * Math.pow(u, 0.8), off = r - centre;
        const lobe = off > 0 ? 1 : -1, flutter = 0.025 * Math.sin(t * 5.3 + lobe * 1.7 + f * 2) * Math.pow(u, 2);
        const d = Math.abs(off + flutter);
        let cov = 1 - smooth(half * 0.72, half, d);
        if (u > 0.45) { const notch = Math.pow((u - 0.45) / 0.55, 1.2) * half * 0.85; cov *= smooth(notch * 0.55, notch, d); }
        cov *= (1 - smooth(0.9, 1.02, u + 0.12 * (d / half))) * (0.55 + 0.45 * smooth(0, 0.2, u));
        cov *= smooth(0.3, 0.75, G);
        if (cov > 0.01 && (!hit || cov > hit.cov * 1.1)) hit = { cov, kind: 'tail', nx: 0, ny: 0, s: s1, u, ray: Math.sin((off / half) * 7 + u * 2), wave };
      }
      if (angled && Math.abs(s1 - FIN.s) < 0.12 && r > FIN.r0 - 0.04) {
        const v = clamp((r - FIN.r0) / (FIN.r1 - FIN.r0)), flap = 0.03 * Math.sin(t * 5 + f * 2.3) * v;
        const width = 0.025 + 0.07 * Math.pow(v, 0.8), dd = Math.abs(s1 - FIN.s - 0.04 * v - flap);
        let cov = (1 - smooth(width * 0.7, width, dd)) * (1 - smooth(0.88, 1.02, v + 0.25 * (dd / width))) * smooth(0.35, 0.6, G);
        if (cov > 0.01 && (!hit || cov > hit.cov * 1.1)) hit = { cov, kind: 'fin', nx: 0, ny: 0, s: s1, u: v, ray: Math.sin((dd / width) * 6 + v * 3) };
      }
      return hit;
    };
    const bgAt = (i, j, pa, pb, pr) => {
      const wx = x0 + (i + 0.5) * cw, wy = y0 + (j + 0.5) * ch;
      const ca = Math.sin(wx * 0.021 + t * 0.55) + Math.sin(wy * 0.027 - t * 0.43) + Math.sin((wx + wy) * 0.015 + t * 0.31);
      const caustic = Math.pow(clamp(1 - Math.abs(ca) / 1.4), 3);
      const edge = 1 - smooth(0.35, 0.75, Math.hypot(wx / W - 0.5, (wy / H - 0.5) * (H / W)) * 1.6);
      let shadow = 0;
      if (emerging && pr < (1.45 + sp) * k) {
        const qa = ((pa - shX) * cS + (pb - shY) * sS) / k, qb = (-(pa - shX) * sS + (pb - shY) * cS) / k;
        for (let f = 0; f < 2; f++) { const g = sample(fish, qa * (f ? -1 : 1) - sp, qb * (f ? -1 : 1)); if (g) shadow = Math.max(shadow, g.body * fade * (G < 0.999 ? 0 : 1)); }
      }
      const twinkle = 0.75 + 0.25 * Math.sin(t * (0.4 + noise(i, j * 3) * 0.6) + noise(j, i) * 40);
      let b = (0.085 + 0.16 * caustic) * edge * (1 - 0.85 * shadow) * dawn * twinkle;
      const hue = noise(i * 0.37, j * 0.61) - 0.5, tint = noise(i * 0.11 + 5, j * 0.13);
      let col = [PAL.water[0] + 60 * hue * tint, PAL.water[1] + 40 * hue, PAL.water[2] + 50 * (0.5 - tint)], ring = false;
      if (reveal > 0) {
        const band = 1 - smooth(0.018, 0.04, Math.abs(pr - 1.24 - sp)), inner = 1 - smooth(0.006, 0.018, Math.abs(pr - 1.13 - sp));
        if (band > 0.02 || inner > 0.02) {
          const a = Math.atan2(pb, pa) - ringSpin, frac = (((Math.PI / 2 - (a + ringSpin)) % TAU) + TAU) % TAU / TAU, shown = smooth(0, 0.06, reveal - frac);
          const dash = smooth(0.2, 0.45, 0.5 + 0.5 * Math.sin(a * 30)) * (0.75 + 0.25 * Math.sin(a * 3 + t * 0.8));
          const rv = Math.max(band * dash, inner * 0.35 * smooth(0.3, 0.7, 0.5 + 0.5 * Math.sin(a * 90))) * shown;
          if (rv > b) { b = rv * (0.85 + 0.15 * Math.sin(t * 1.5 + noise(i, j) * 6)); col = PAL.ring; ring = true; }
        }
      }
      return [col, b, ring];
    };
    for (let j = 0; j < rows; j++) {
      const v = -((y0 + (j + 0.5) * ch) - oy) / R;
      for (let i = 0; i < cols; i++) {
        const u = ((x0 + (i + 0.5) * cw) - ox) / R;
        const a11 = u * sY - CAMERA * cY, a12 = -u * sT * cY - CAMERA * sT * sY, a21 = v * sY, a22 = -v * sT * cY - CAMERA * cT;
        const det = a11 * a22 - a12 * a21;
        if (Math.abs(det) < 1e-6) continue;
        const pa = (-u * CAMERA * a22 + v * CAMERA * a12) / det, pb = (-v * CAMERA * a11 + u * CAMERA * a21) / det;
        const pr = Math.hypot(pa, pb);
        let best = null;
        if (emerging && pr < (1.45 + sp) * k) {
          const qa = (pa * cS + pb * sS) / k, qb = (-pa * sS + pb * cS) / k, qr = Math.hypot(qa, qb);
          const sw = 0.07 * Math.sin(qr * 6 - t * 3), cw2 = Math.cos(sw), sw2 = Math.sin(sw);
          const lx = qa * cw2 - qb * sw2, ly = qa * sw2 + qb * cw2;
          for (let f = 0; f < 2; f++) {
            const sign = f ? -1 : 1, hit = fishAt(lx * sign - sp, ly * sign, f);
            if (hit && (!best || hit.cov > best.cov)) { hit.f = f; hit.lx = lx * sign - sp; hit.ly = ly * sign; best = hit; }
          }
        }
        if (best) {
          const { f } = best, white = f === 0;
          const nlx = best.nx * (f ? -1 : 1), nly = best.ny * (f ? -1 : 1), nz = Math.sqrt(Math.max(0, 1 - best.nx * best.nx - best.ny * best.ny));
          const rx = nlx * cS - nly * sS, ry = nlx * sS + nly * cS;
          const y2 = ry * cT - nz * sT, z2 = ry * sT + nz * cT, n0 = rx * cY + z2 * sY, n2 = -rx * sY + z2 * cY;
          const diff = Math.max(0, n0 * LIGHT[0] + y2 * LIGHT[1] + n2 * LIGHT[2]), spec = Math.pow(Math.max(0, n0 * HALF[0] + y2 * HALF[1] + n2 * HALF[2]), 28);
          const ripple = 1 + 0.12 * Math.sin(best.s * 6.5 - t * 2.6 + f * Math.PI) * lean;
          const scales = 0.93 + 0.07 * Math.sin(best.lx * 40 + Math.sin(best.ly * 40) * 1.3) * Math.sin(best.ly * 40 + Math.sin(best.lx * 40));
          const rim = Math.pow(clamp(1 - n2), 2.2);
          const eye = smooth(0.13, 0.105, Math.hypot(best.lx, best.ly - 0.5)), gloss = smooth(0.05, 0.02, Math.hypot(best.lx + 0.035, best.ly - 0.535));
          let col, b;
          if (best.kind !== 'body') {
            const tip = best.u, sheen = best.kind === 'tail' ? 0.5 + 0.5 * best.wave : 0.5;
            col = white ? PAL.whiteFin : PAL.blueFin; col = [col[0] + (255 - col[0]) * tip * 0.4, col[1] + (255 - col[1]) * tip * 0.4, col[2] + (255 - col[2]) * tip * 0.4];
            b = (0.62 + 0.25 * sheen + 0.2 * tip) * (0.75 + 0.3 * (0.5 + 0.5 * best.ray));
          } else {
            const lit = clamp((0.1 + 0.9 * diff) * ripple * scales), base = white ? PAL.white : PAL.blue, low = white ? PAL.whiteShade : PAL.blueShade, rc = white ? PAL.whiteRim : PAL.blueRim;
            col = [low[0] + (base[0] - low[0]) * lit + 255 * spec * 0.55, low[1] + (base[1] - low[1]) * lit + 255 * spec * 0.55, low[2] + (base[2] - low[2]) * lit + 255 * spec * 0.55];
            col = [col[0] + (rc[0] - col[0]) * rim * 0.7, col[1] + (rc[1] - col[1]) * rim * 0.7, col[2] + (rc[2] - col[2]) * rim * 0.7];
            b = 0.5 + 0.5 * lit + 0.4 * spec + 0.35 * rim;
            if (eye > 0) { const ec = white ? [60, 110, 240] : [250, 248, 242]; col = [col[0] + (ec[0] - col[0]) * eye, col[1] + (ec[1] - col[1]) * eye, col[2] + (ec[2] - col[2]) * eye]; b = b + (1 - b) * eye; }
            if (gloss > 0) { col = [col[0] + (255 - col[0]) * gloss, col[1] + (255 - col[1]) * gloss, col[2] + (255 - col[2]) * gloss]; b += 0.4 * gloss; }
          }
          if (glintOn) {
            const gu = best.lx * Math.cos(0.6) + best.ly * Math.sin(0.6), gl = Math.exp(-Math.pow((gu - gp) / 0.14, 2)) * Math.sin(glintPhase * Math.PI);
            if (gl > 0.02) { b += 0.4 * gl; col = [col[0] + (255 - col[0]) * gl * 0.55, col[1] + (255 - col[1]) * gl * 0.55, col[2] + (255 - col[2]) * gl * 0.55]; }
          }
          const [bc, bb] = bgAt(i, j, pa, pb, pr);
          if (bgOn(i, j)) put(i, j, bgGlyph(i, j), bc, bb * (1 - best.cov));
          put(i, j, fishGlyph(i, j), col, b * best.cov * (0.15 + 0.85 * fade));
        } else {
          let ballCov = 0;
          const ballD = Math.hypot(pa, pb) / Math.max(ballR, 1e-6);
          if (ballR > 0.002 && ballD < 1.05 && ballFade > 0) {
            const cov = smooth(1.02, 0.9, ballD) * ballFade, nz = Math.sqrt(Math.max(0, 1 - Math.min(1, ballD * ballD)));
            const bx = pa / ballR, by = pb / ballR, diff = Math.max(0, bx * LIGHT[0] + by * LIGHT[1] + nz * LIGHT[2]), spec = Math.pow(Math.max(0, bx * HALF[0] + by * HALF[1] + nz * HALF[2]), 30);
            const cs2 = Math.cos(swirl), sn2 = Math.sin(swirl), yx = bx * cs2 + by * sn2, yy = -bx * sn2 + by * cs2;
            const d1 = Math.hypot(yx, yy - 0.5), d2 = Math.hypot(yx, yy + 0.5), white = d1 < 0.5 ? true : d2 < 0.5 ? false : yx > 0;
            const base = white ? PAL.white : PAL.blue, low = white ? PAL.whiteShade : PAL.blueShade, lit = clamp(0.12 + 0.88 * diff), rim = Math.pow(1 - nz, 2.5), rc = white ? PAL.whiteRim : PAL.blueRim;
            let col = [low[0] + (base[0] - low[0]) * lit + 255 * spec * 0.6, low[1] + (base[1] - low[1]) * lit + 255 * spec * 0.6, low[2] + (base[2] - low[2]) * lit + 255 * spec * 0.6];
            col = [col[0] + (rc[0] - col[0]) * rim * 0.6, col[1] + (rc[1] - col[1]) * rim * 0.6, col[2] + (rc[2] - col[2]) * rim * 0.6];
            put(i, j, fishGlyph(i, j), col, (0.55 + 0.45 * lit + 0.5 * spec + 0.3 * rim) * cov);
            ballCov = cov;
          }
          const [bc, bb, ring] = bgAt(i, j, pa, pb, pr);
          if (ring) put(i, j, 'xo*:o.x'[Math.floor(noise(i * 3, j) * 7)], bc, bb * (1 - ballCov));
          else if (bgOn(i, j)) put(i, j, bgGlyph(i, j), bc, bb * (1 - ballCov));
        }
      }
    }
  }
  return { layout, draw };
}
