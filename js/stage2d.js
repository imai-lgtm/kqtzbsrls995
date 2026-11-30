// ②溶接・③木工の場面を描く（Canvas 2D）。絵は作業台の絵、その上に溶接のあと・火花・メジャー・切り口などを重ねる
// 作業の箱：縦横 2:3 の箱を画面に入れ、その中を 0〜1 で表す（logic.js と同じ）
import { CONFIG } from './logic.js';

const IMGS = {};
function img(name) {
  if (!IMGS[name]) { const im = new Image(); im.src = `img/${name}.webp`; IMGS[name] = im; }
  const im = IMGS[name];
  return im.complete && im.naturalWidth ? im : null;
}
export function preload2d() { ['weld_bench', 'wood_board', 'wood_cargo', 't_torch', 't_grinder', 't_tape', 't_saw', 't_driver', 't_screw'].forEach(img); }

export function createStage2D(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1, H = 1, dpr = 1;
  const box = { x: 0, y: 0, w: 1, h: 1 };
  const sparks = [];
  const beadT = {}; // 溶接のあとのマスが できた時刻（冷えていく色のため）
  let t = 0;
  let finger = null; // 指の位置（作業の箱の中）
  let land = false;

  function resize(w, h, isLand, top) {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = w; H = h; land = isLand;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    // 縦長：横はばいっぱい（はみ出す分は上下を切る）。横長：高さいっぱいで左寄せ
    if (!isLand) {
      box.w = w; box.h = w * 1.5;
      if (box.h > h) { box.h = h; box.w = h / 1.5; }
      box.x = (w - box.w) / 2; box.y = Math.max(top * 0.4, (h - box.h) / 2);
      if (box.y + box.h > h) box.y = h - box.h;
    } else {
      box.h = h; box.w = h / 1.5; box.x = Math.max(0, w * 0.27 - box.w / 2); box.y = 0;
    }
  }
  const X = (u) => box.x + u * box.w;
  const Y = (v) => box.y + v * box.h;
  const toBox = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return [(cx - r.left - box.x) / box.w, (cy - r.top - box.y) / box.h];
  };

  function cover(im, dark = 0) {
    // 周り（箱の外）は同じ絵を暗くして敷く
    const s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    ctx.drawImage(im, (W - im.naturalWidth * s) / 2, (H - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    if (dark) { ctx.fillStyle = `rgba(4,10,28,${dark})`; ctx.fillRect(0, 0, W, H); }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24; ctx.fillStyle = '#000'; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.restore();
    ctx.drawImage(im, box.x, box.y, box.w, box.h);
  }
  function spark(x, y, n, hot = true, spread = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 260) * spread;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.25 + Math.random() * 0.45, age: 0, hot });
    }
  }
  function drawSparks(dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; if (p.dust) continue; // 木くずは drawDust で描く
      p.age += dt; if (p.age > p.life) { sparks.splice(i, 1); continue; }
      p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.age / p.life;
      ctx.strokeStyle = p.hot ? `rgba(255,${180 + 60 * k | 0},${80 * k | 0},${k})` : `rgba(255,150,40,${k})`;
      ctx.lineWidth = 2 * dpr / dpr + 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); ctx.stroke();
    }
    ctx.restore();
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function ring(x, y, r, a = 1) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,198,26,${a})`; ctx.lineWidth = Math.max(3, box.w * 0.008);
    ctx.shadowColor = 'rgba(255,198,26,.9)'; ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.12 * Math.sin(t * 6)), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  function sprite(name, x, y, w, rot = 0, ax = 0.5, ay = 0.5) {
    const im = img(name); if (!im) return;
    const h = w * im.naturalHeight / im.naturalWidth;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(im, -w * ax, -h * ay, w, h); ctx.restore();
  }

  // ---------- ② 溶接 ----------
  function drawWeld(S, dt) {
    const Wd = S.weld; const C = CONFIG.weld;
    const im = img('weld_bench');
    if (im) cover(im, 0.78); else { ctx.fillStyle = '#2a2f38'; ctx.fillRect(0, 0, W, H); }
    // 仮付けのあと
    Wd.tacked.forEach((k) => { const [u, v] = C.tacks[k]; bead(X(u), Y(v), box.w * 0.018, 1, 'tack' + k); });
    // 本溶接のあと
    C.seams.forEach((sm, si) => drawBeadSeam(Wd, sm, si));
    // 案内
    if (Wd.sub === 'tack') C.tacks.forEach((p, i) => { if (!Wd.tacked.includes(i)) ring(X(p[0]), Y(p[1]), box.w * 0.05); });
    if (Wd.sub === 'bead' && Wd.seam < C.seams.length) {
      const sm = C.seams[Wd.seam];
      ctx.save();
      ctx.setLineDash([box.w * 0.02, box.w * 0.016]); ctx.lineDashOffset = -t * 40;
      ctx.strokeStyle = 'rgba(255,214,60,.9)'; ctx.lineWidth = Math.max(3, box.w * 0.008);
      const p0 = Wd.prog;
      ctx.beginPath();
      ctx.moveTo(X(sm.a[0] + (sm.b[0] - sm.a[0]) * p0), Y(sm.a[1] + (sm.b[1] - sm.a[1]) * p0));
      ctx.lineTo(X(sm.b[0]), Y(sm.b[1])); ctx.stroke();
      ctx.restore();
      if (!Wd.down) { const tx = X(sm.a[0] + (sm.b[0] - sm.a[0]) * p0), ty = Y(sm.a[1] + (sm.b[1] - sm.a[1]) * p0); ring(tx, ty, box.w * 0.045); }
      // お手本の点（青く光る）：この速さについていく
      const gp = Math.max(Wd.guide || 0, p0);
      const gx = X(sm.a[0] + (sm.b[0] - sm.a[0]) * gp), gy = Y(sm.a[1] + (sm.b[1] - sm.a[1]) * gp);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(gx, gy, box.w * (0.05 + 0.01 * Math.sin(t * 8)), 'rgba(80,200,255,.95)');
      ctx.restore();
      ctx.save(); ctx.strokeStyle = 'rgba(160,230,255,.95)'; ctx.lineWidth = Math.max(2, box.w * 0.006);
      ctx.beginPath(); ctx.arc(gx, gy, box.w * 0.028, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    // 溶接中：アークの光・火花・トーチ
    if (Wd.sub === 'bead' && Wd.down && Wd.warn == null && Wd.seam < C.seams.length) {
      const sm = C.seams[Wd.seam];
      const tx = X(sm.a[0] + (sm.b[0] - sm.a[0]) * Wd.prog), ty = Y(sm.a[1] + (sm.b[1] - sm.a[1]) * Wd.prog);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(tx, ty, box.w * (0.12 + Math.random() * 0.03), 'rgba(190,225,255,.95)');
      glow(tx, ty, box.w * 0.03, 'rgba(255,255,255,1)');
      ctx.restore();
      if (Math.random() < 0.9) spark(tx, ty, 2 + (Math.random() * 3 | 0));
      if (Math.random() < 0.5) smoke.push({ x: tx + (Math.random() - 0.5) * 6, y: ty - 4, r: box.w * (0.015 + Math.random() * 0.01), age: 0, life: 1.4 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 14 });
      drawSmoke(dt);
      sprite('t_torch', tx, ty, box.w * 0.2, 0, 0.1, 0.02);
      const sp = Wd.speed;
      const [lbl, col] = sp > C.goodHi ? ['はやい！', '#ff9a4d'] : sp < C.goodLo ? ['おそい', '#7fb2ff'] : ['ちょうどいい！', '#7dffb8'];
      ctx.save(); ctx.font = `900 ${Math.round(box.w * 0.06)}px 'Zen Kaku Gothic New',sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = Math.max(3, box.w * 0.012); ctx.strokeStyle = 'rgba(6,16,45,.9)'; ctx.strokeText(lbl, tx, ty - box.w * 0.12);
      ctx.fillStyle = col; ctx.fillText(lbl, tx, ty - box.w * 0.12); ctx.restore();
    } else if (Wd.sub === 'bead' && finger) {
      sprite('t_torch', X(finger[0]), Y(finger[1]), box.w * 0.2, 0, 0.1, 0.02);
    }
    if (Wd.sub === 'grind' || (Wd.sub === 'done' && Wd.bumps)) {
      const sm = C.seams[0];
      const L = (p) => [X(sm.a[0] + (sm.b[0] - sm.a[0]) * p), Y(sm.a[1] + (sm.b[1] - sm.a[1]) * p)];
      // 削る面（棚板が当たる面）をうすく示す
      if (Wd.sub === 'grind') {
        ctx.save(); ctx.strokeStyle = 'rgba(255,214,60,.5)'; ctx.lineWidth = box.w * 0.075; ctx.lineCap = 'round'; ctx.globalAlpha = 0.18;
        ctx.beginPath(); ctx.moveTo(...L(0)); ctx.lineTo(...L(1)); ctx.stroke(); ctx.restore();
      }
      Wd.bumps.forEach((bp) => {
        const [x, y] = L(bp.p);
        const rr = box.w * 0.034;
        if (bp.h > 0.02) {
          // 余盛り：うろこ模様のビードが、もこっと盛り上がっている（高さ k に合わせて太く・影も濃く）
          const k = bp.h;
          ctx.save();
          ctx.fillStyle = `rgba(0,0,0,${0.18 + 0.22 * k})`; ctx.beginPath(); ctx.ellipse(x + rr * 0.15, y + rr * 0.3, rr * 1.7, rr * (0.35 + 0.3 * k), 0, 0, Math.PI * 2); ctx.fill();
          for (let j = -4; j <= 4; j++) {
            const xx = x + j * rr * 0.36, fall = 1 - Math.pow(Math.abs(j) / 5, 2);
            const rad = rr * (0.42 + 0.5 * k * fall);
            const yy = y - rr * 0.45 * k * fall;
            const g = ctx.createRadialGradient(xx - rad * 0.25, yy - rad * 0.4, rad * 0.1, xx, yy, rad * 1.1);
            g.addColorStop(0, '#eef1f5'); g.addColorStop(0.5, '#979ea8'); g.addColorStop(1, '#40454e');
            ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(xx, yy, rad * 0.9, rad, 0, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = Math.max(1, rad * 0.14);
            ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(xx + rad * 0.12, yy, rad * 0.78, -1.1, 1.1); ctx.stroke();
            ctx.strokeStyle = 'rgba(25,28,34,.5)'; ctx.beginPath(); ctx.arc(xx - rad * 0.05, yy, rad * 0.9, -1.25, 1.25); ctx.stroke();
          }
          ctx.restore();
          if (Wd.sub === 'grind') {
            // 光る印（ここを削る）
            ctx.save(); ctx.strokeStyle = `rgba(255,214,60,${0.65 + 0.35 * Math.sin(t * 6)})`; ctx.lineWidth = Math.max(2.5, box.w * 0.007);
            ctx.beginPath(); ctx.arc(x, y, box.w * 0.06, 0, Math.PI * 2); ctx.stroke();
            // 残りの高さのメーター
            ctx.fillStyle = 'rgba(6,16,45,.8)'; ctx.fillRect(x - box.w * 0.035, y + box.w * 0.07, box.w * 0.07, box.w * 0.014);
            ctx.fillStyle = '#ffc61a'; ctx.fillRect(x - box.w * 0.035, y + box.w * 0.07, box.w * 0.07 * k, box.w * 0.014);
            ctx.restore();
          }
        } else {
          // えぐれ（削りすぎ）：へこんで黒ずんだ跡
          if (bp.gouged) { ctx.save(); const g = ctx.createRadialGradient(x, y, 1, x, y, rr); g.addColorStop(0, 'rgba(25,18,14,.9)'); g.addColorStop(1, 'rgba(70,50,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rr * 1.1, rr * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
          if (Wd.sub === 'grind') {
            ctx.save(); ctx.font = `900 ${Math.round(box.w * 0.032)}px 'Zen Kaku Gothic New',sans-serif`; ctx.textAlign = 'center';
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,16,45,.9)'; const tx = bp.gouged ? '削りすぎ' : '平ら';
            ctx.strokeText(tx, x, y + box.w * 0.08); ctx.fillStyle = bp.gouged ? '#ff8a8a' : '#7dffb8'; ctx.fillText(tx, x, y + box.w * 0.08); ctx.restore();
          }
        }
      });
      if (Wd.sub === 'grind' && finger) {
        const fx = X(finger[0]), fy = Y(finger[1]);
        const on = Wd.down && Wd.grinding;
        if (on) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(fx, fy, box.w * 0.05, 'rgba(255,170,60,.7)'); ctx.restore();
          if (Wd.grinding.h > 0) spark(fx, fy, 4, true, 1.6);
          else spark(fx, fy, 2, true, 0.8);
        }
        // 少し傾けて当てる（15〜30°）
        // 円盤のふちが指の所に当たるように、本体は上へ（削る所が見えるように）
        sprite('t_grinder', fx, fy, box.w * 0.3, Math.PI - 0.32 + (Wd.down ? Math.sin(t * 40) * 0.02 : 0), 0.37, 0.03);
        if (on) {
          const over = Wd.grinding.h <= 0;
          ctx.save(); ctx.font = `900 ${Math.round(box.w * 0.05)}px 'Zen Kaku Gothic New',sans-serif`; ctx.textAlign = 'center';
          const lbl = over ? 'もう平ら！ 次へ' : '削れている';
          ctx.lineWidth = Math.max(3, box.w * 0.012); ctx.strokeStyle = 'rgba(6,16,45,.9)'; ctx.strokeText(lbl, fx, fy + box.w * 0.17);
          ctx.fillStyle = over ? '#ff9a4d' : '#7dffb8'; ctx.fillText(lbl, fx, fy + box.w * 0.17); ctx.restore();
        }
      }
    }
    // 遮光面ごしの見え方（溶接中は 周りが暗い緑になる）
    if (Wd.sub === 'bead' || Wd.sub === 'tack') {
      ctx.save();
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(10,40,20,0)'); g.addColorStop(1, Wd.down ? 'rgba(5,25,12,.55)' : 'rgba(5,25,12,.3)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    drawSparks(dt);
  }
  // 溶接の煙（アークの上に、うっすら立ちのぼる）
  const smoke = [];
  function drawSmoke(dt) {
    ctx.save();
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i]; p.age += dt; if (p.age > p.life) { smoke.splice(i, 1); continue; }
      p.y -= 28 * dt; p.x += p.vx * dt; p.r += 10 * dt;
      const k = 1 - p.age / p.life;
      ctx.fillStyle = `rgba(200,205,212,${0.16 * k})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  const frac = (v) => v - Math.floor(v);
  // 本溶接のビード：うろこ模様（さざ波）が重なった本物の形。まわりは熱で麦わら色〜青に変わる。
  //   グラインダーで削った所は、まわりと同じ高さ（ツライチ）の、削り目の入った銀色
  function drawBeadSeam(Wd, sm, si) {
    const cells = Wd.cells[si]; const n = cells.length; const SUB = 3, steps = n * SUB;
    const ang = Math.atan2(Y(sm.b[1]) - Y(sm.a[1]), X(sm.b[0]) - X(sm.a[0]));
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const segLen = Math.hypot(X(sm.b[0]) - X(sm.a[0]), Y(sm.b[1]) - Y(sm.a[1])) / steps;
    const pts = [];
    for (let s = 0; s < steps; s++) {
      const c = Math.floor(s / SUB); const q = cells[c]; if (q <= 0) continue;
      const f = (s + 0.5) / steps;
      const x = X(sm.a[0] + (sm.b[0] - sm.a[0]) * f), y = Y(sm.a[1] + (sm.b[1] - sm.a[1]) * f);
      const key = si + ':' + c; if (!beadT[key]) beadT[key] = t;
      const heat = Math.max(0, 1 - (t - beadT[key]) / 1.8);
      const r = box.w * (q < 0.5 ? 0.0085 : q < 0.7 ? 0.017 : 0.0125);
      let g = 0;
      if (si === 0 && Wd.bumps) { const bp = Wd.bumps.find((b) => Math.abs(b.p - f) <= 0.1001); if (bp) g = 1 - Math.min(1, bp.h); }
      pts.push({ s, x, y, r, q, heat, g });
    }
    // 熱で色が変わった跡（ビードのまわり）
    ctx.save();
    for (const p of pts) {
      const hz = ctx.createRadialGradient(p.x, p.y, p.r * 0.6, p.x, p.y, p.r * 2.8);
      hz.addColorStop(0, `rgba(70,90,150,${0.22 * (1 - p.g)})`); hz.addColorStop(0.5, `rgba(190,150,80,${0.16 * (1 - p.g)})`); hz.addColorStop(1, 'rgba(190,150,80,0)');
      ctx.fillStyle = hz; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // ビード本体（さざ波を1つずつ重ねる）
    for (const p of pts) {
      if (p.g >= 0.98) continue;
      ctx.save(); ctx.globalAlpha = 1 - p.g * 0.92;
      const cx = p.x, cy = p.y, r = p.r;
      const gr = ctx.createRadialGradient(cx - sa * r * 0.3 - ca * r * 0.2, cy - r * 0.35, r * 0.1, cx, cy, r * 1.15);
      const hot = p.heat;
      gr.addColorStop(0, `rgb(${232 + hot * 23 | 0},${234 - hot * 30 | 0},${238 - hot * 160 | 0})`);
      gr.addColorStop(0.55, `rgb(${148 + hot * 100 | 0},${150 + hot * 30 | 0},${158 - hot * 110 | 0})`);
      gr.addColorStop(1, `rgb(${58 + hot * 120 | 0},${60 + hot * 20 | 0},${68})`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.05, r, ang, 0, Math.PI * 2); ctx.fill();
      // さざ波のふち（進む向きの前側に明るい線、後ろ側に影）
      ctx.lineWidth = Math.max(1, r * 0.16);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(cx + ca * r * 0.15, cy + sa * r * 0.15, r * 0.82, ang - 1.1, ang + 1.1); ctx.stroke();
      ctx.strokeStyle = 'rgba(25,28,34,.45)'; ctx.beginPath(); ctx.arc(cx - ca * r * 0.05, cy - sa * r * 0.05, r * 0.95, ang - 1.25, ang + 1.25); ctx.stroke();
      ctx.restore();
      if (hot > 0.03) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(cx, cy, r * 2.4, `rgba(255,130,30,${hot * 0.55})`); ctx.restore(); }
    }
    // 削った所：ツライチの銀色の面と、削り目
    for (const p of pts) {
      if (p.g <= 0.02) continue;
      ctx.save(); ctx.globalAlpha = p.g;
      ctx.translate(p.x, p.y); ctx.rotate(ang);
      const w = segLen * 1.08, hh = p.r * 2.3;
      const lg = ctx.createLinearGradient(0, -hh / 2, 0, hh / 2);
      lg.addColorStop(0, 'rgba(120,128,138,.0)'); lg.addColorStop(0.2, '#aeb6c1'); lg.addColorStop(0.5, '#f1f5fa'); lg.addColorStop(0.8, '#a9b1bc'); lg.addColorStop(1, 'rgba(120,128,138,0)');
      ctx.fillStyle = lg; ctx.fillRect(-w / 2, -hh / 2, w, hh);
      ctx.strokeStyle = 'rgba(90,96,106,.35)'; ctx.lineWidth = 0.8;
      for (let k = 0; k < 3; k++) { const o = (frac(Math.sin((p.s * 3 + k) * 12.9898) * 43758.5) - 0.5) * hh * 0.7; ctx.beginPath(); ctx.moveTo(-w / 2, o); ctx.quadraticCurveTo(0, o + hh * 0.12, w / 2, o); ctx.stroke(); }
      ctx.restore();
    }
  }
  // 溶接のあと（できたては白〜オレンジ、冷えると虹色がかった銀）
  function bead(x, y, r, q, key, sm) {
    if (!beadT[key]) beadT[key] = t;
    const age = t - beadT[key];
    const heat = Math.max(0, 1 - age / 1.6);
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, `rgb(${235},${236 - heat * 40 | 0},${240 - heat * 200 | 0})`);
    g.addColorStop(0.6, `rgb(${150 + heat * 105 | 0},${150 + heat * 40 | 0},${160 - heat * 140 | 0})`);
    g.addColorStop(1, `rgba(${70 + heat * 150 | 0},${72 + heat * 20 | 0},${80},.95)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    if (sm) { const ang = Math.atan2(sm.b[1] - sm.a[1], sm.b[0] - sm.a[0]); ctx.ellipse(x, y, r * 1.25, r, ang, 0, Math.PI * 2); }
    else ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (heat > 0.05) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * 2.4, `rgba(255,140,40,${heat * 0.6})`); }
    ctx.restore();
  }

  // ---------- ③ 木工 ----------
  const BOARD = { x0: 0.124, x1: 0.867, y0: 0.077, y1: 0.944 }; // 板の位置（wood_board の絵に合わせる）
  const markY = () => BOARD.y1 - (CONFIG.wood.target / CONFIG.wood.tapeMax) * (BOARD.y1 - BOARD.y0) * 1.0;
  function drawWood(S, dt) {
    const D = S.wood; const C = CONFIG.wood;
    if (['measure', 'guide', 'cut', 'stop'].includes(D.sub)) {
      const im = img('wood_board');
      if (im) cover(im, 0.78); else { ctx.fillStyle = '#c9a77a'; ctx.fillRect(0, 0, W, H); }
      const bx = X(BOARD.x0 + 0.05);
      const by1 = Y(BOARD.y1);
      const span = (BOARD.y1 - BOARD.y0) * box.h;
      const font = (k, w = 900) => `${w} ${Math.round(box.w * k)}px 'Zen Kaku Gothic New',sans-serif`;
      const label = (txt, x, y, col, k = 0.036, align = 'left') => { ctx.save(); ctx.font = font(k); ctx.textAlign = align; ctx.lineWidth = Math.max(3, box.w * 0.01); ctx.strokeStyle = 'rgba(6,16,45,.88)'; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.restore(); };
      if (D.sub === 'measure') {
        const my = Y(markY());
        ctx.save(); ctx.strokeStyle = 'rgba(10,79,214,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X(BOARD.x0), my); ctx.lineTo(X(BOARD.x1), my); ctx.stroke(); ctx.restore();
        ctx.fillStyle = 'rgba(10,79,214,.85)'; ctx.font = font(0.035);
        ctx.fillText('1800mm', X(BOARD.x0 + 0.13), my - box.w * 0.015);
        // メジャーのテープ
        const len = (D.tape / C.tapeMax) * span;
        const tw = box.w * 0.05;
        if (len > 0) {
          ctx.fillStyle = '#ffd21f'; ctx.fillRect(bx - tw / 2, by1 - len, tw, len);
          ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1;
          const mmPx = span / C.tapeMax;
          for (let mm = 0; mm <= D.tape; mm += 50) {
            const y = by1 - mm * mmPx; const big = mm % 500 === 0;
            ctx.beginPath(); ctx.moveTo(bx - tw / 2, y); ctx.lineTo(bx - tw / 2 + (big ? tw * 0.7 : tw * 0.35), y); ctx.stroke();
          }
          ctx.fillStyle = '#333'; ctx.fillRect(bx - tw / 2 - 2, by1 - len - 4, tw + 4, 6);
        }
        sprite('t_tape', bx, by1 + box.w * 0.04, box.w * 0.2);
      } else {
        const my = Y(D.markY ?? markY());
        const G = D.guide, K = D.cut;
        const gy = Y(G.y);
        const off = C.guideOff * box.h;
        const xa = X(BOARD.x0), xb = X(BOARD.x1);
        // 墨線（切る線）
        ctx.save(); ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xa, my); ctx.lineTo(xb, my); ctx.stroke(); ctx.restore();
        if (D.sub === 'guide') {
          if (Math.abs(gy + off - my) >= box.h * 0.0008) label('墨線（ここを切る）', X(BOARD.x1) - box.w * 0.01, my + box.w * 0.05, '#ffffff', 0.032, 'right');
        }
        // 切り口（送りの速さが悪い所は、焦げ・ささくれ）
        if (K.prog > 0) {
          const ky = gy + off;
          const n = C.sawCells;
          ctx.save(); ctx.lineCap = 'round';
          for (let c = 0; c < n; c++) {
            const f0 = c / n, f1 = Math.min(K.prog, (c + 1) / n); if (f1 <= f0) break;
            const q = K.cells[c] || 1;
            ctx.strokeStyle = q >= 0.9 ? 'rgba(50,32,16,.9)' : q >= 0.7 ? 'rgba(30,18,8,.95)' : 'rgba(20,10,5,1)';
            ctx.lineWidth = Math.max(3, box.w * (q >= 0.9 ? 0.008 : 0.012));
            ctx.beginPath();
            const x0 = X(BOARD.x0 + (BOARD.x1 - BOARD.x0) * f0), x1 = X(BOARD.x0 + (BOARD.x1 - BOARD.x0) * f1);
            if (q >= 0.9) { ctx.moveTo(x0, ky); ctx.lineTo(x1, ky); }
            else { const m = 5; for (let i = 0; i <= m; i++) { const xx = x0 + (x1 - x0) * i / m; const yy = ky + Math.sin((c * 7 + i) * 2.3) * box.w * (q >= 0.7 ? 0.003 : 0.006); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); } }
            ctx.stroke();
          }
          ctx.restore();
        }
        // 丸ノコ定規（アルミのバー）。下の辺を丸ノコのベースが すべる
        const rh = box.w * 0.06;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = G.drag ? 16 : 6; ctx.shadowOffsetY = G.drag ? 8 : 3;
        const rg = ctx.createLinearGradient(0, gy - rh, 0, gy);
        rg.addColorStop(0, '#e9edf2'); rg.addColorStop(0.5, '#b9c0c9'); rg.addColorStop(1, '#8c949e');
        ctx.fillStyle = rg; ctx.fillRect(xa - box.w * 0.03, gy - rh, xb - xa + box.w * 0.06, rh);
        ctx.restore();
        ctx.save(); ctx.strokeStyle = 'rgba(40,44,52,.6)'; ctx.lineWidth = 1;
        for (let i = 0; i <= 40; i++) { const x = xa + (xb - xa) * i / 40; ctx.beginPath(); ctx.moveTo(x, gy - rh); ctx.lineTo(x, gy - rh + (i % 5 ? rh * 0.2 : rh * 0.38)); ctx.stroke(); }
        ctx.fillStyle = '#e63946'; ctx.fillRect(xa - box.w * 0.03, gy - 2, xb - xa + box.w * 0.06, 2); // 当てる辺
        ctx.restore();
        if (D.sub === 'guide') {
          // 定規に当てた丸ノコ（うすく）と、刃が通る線（赤い点線）。この線を墨線に重ねる
          const by = gy + off;
          const okLine = Math.abs(by - my) < box.h * 0.0008;
          ctx.save(); ctx.globalAlpha = 0.5; sprite('t_saw', xa + box.w * 0.2, by, box.w * 0.34, Math.PI / 2, 0.5, 0.18); ctx.restore();
          ctx.save(); ctx.strokeStyle = okLine ? '#2ee88a' : '#ff3b3b'; ctx.lineWidth = Math.max(2.5, box.w * 0.007); ctx.setLineDash([box.w * 0.025, box.w * 0.015]); ctx.lineDashOffset = -t * 30;
          ctx.beginPath(); ctx.moveTo(xa, by); ctx.lineTo(xb, by); ctx.stroke(); ctx.restore();
          label(okLine ? '刃の線が墨線にピッタリ！' : '刃が通る線', xa + box.w * 0.34, by + box.w * 0.05, okLine ? '#2ee88a' : '#ff6b6b', 0.034, 'left');
          // 定規の端から刃までの距離（矢印）
          const ax = X(BOARD.x1) - box.w * 0.04;
          ctx.save(); ctx.strokeStyle = '#ffd23f'; ctx.fillStyle = '#ffd23f'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ax, gy); ctx.lineTo(ax, by); ctx.stroke();
          [[gy, 1], [by, -1]].forEach(([yy, d]) => { ctx.beginPath(); ctx.moveTo(ax, yy); ctx.lineTo(ax - 4, yy + d * 7); ctx.lineTo(ax + 4, yy + d * 7); ctx.fill(); });
          ctx.restore();
          if (!G.drag) { ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5); label('▲▼ 定規を動かす', (xa + xb) / 2, gy - rh - box.w * 0.02, '#ffffff', 0.036, 'center'); ctx.restore(); }
        } else {
          // クランプ（定規を固定）
          [xa - box.w * 0.01, xb + box.w * 0.01].forEach((x) => { ctx.fillStyle = '#e8a312'; ctx.fillRect(x - box.w * 0.02, gy - rh - box.w * 0.015, box.w * 0.04, rh + box.w * 0.03); ctx.fillStyle = '#333'; ctx.fillRect(x - box.w * 0.006, gy - rh - box.w * 0.04, box.w * 0.012, box.w * 0.03); });
        }
        if (D.sub === 'cut' || D.sub === 'stop') {
          const ky = gy + off;
          const xNow = X(BOARD.x0 + (BOARD.x1 - BOARD.x0) * K.prog);
          const spin = D.sub === 'cut' ? K.down : D.cut.stopT < C.sawStop;
          if (D.sub === 'cut' && K.down && K.speed > 0.15) for (let i = 0; i < 2; i++) sparks.push({ x: xNow, y: ky, vx: -80 - Math.random() * 120, vy: (Math.random() - 0.5) * 160, life: 0.4, age: 0, hot: false, dust: true });
          sprite('t_saw', xNow + box.w * 0.02 + (spin ? Math.sin(t * 60) * 0.6 : 0), ky, box.w * 0.34, Math.PI / 2, 0.5, 0.18);
          if (D.sub === 'cut') {
            if (!K.down) {
              ring(xNow, ky, box.w * 0.05);
              label(K.prog < 0.01 ? '丸ノコを押さえて、右へ送る ▶' : 'つづきから右へ ▶', xNow + box.w * 0.07, ky + box.w * 0.11, '#ffffff', 0.036);
            } else {
              const sp = K.speed;
              const [lbl, col] = sp > C.sawGoodHi ? ['はやい！', '#ff9a4d'] : sp < C.sawGoodLo ? ['おそい（焦げる）', '#7fb2ff'] : ['ちょうどいい！', '#7dffb8'];
              label(lbl, xNow, ky - box.w * 0.2, col, 0.055, 'center');
            }
          } else {
            const k = Math.min(1, D.cut.stopT / C.sawStop);
            ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = box.w * 0.014;
            ctx.beginPath(); ctx.arc(xNow, ky, box.w * 0.09, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(xNow, ky, box.w * 0.09, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke(); ctx.restore();
            label('刃が止まるまで待つ', xNow - box.w * 0.02, ky - box.w * 0.14, '#ffd23f', 0.045, 'right');
          }
        }
      }
      drawDust(dt);
    } else {
      // はめ込み・ビス留め：荷室を上から
      const im = img('wood_cargo');
      if (im) cover(im, 0.78); else { ctx.fillStyle = '#888'; ctx.fillRect(0, 0, W, H); }
      const [sx, sy] = C.slot;
      const sw = C.slotW, sh = C.slotH;
      const B = D.board;
      if (D.sub === 'place') {
        ctx.save(); ctx.strokeStyle = `rgba(255,198,26,${0.6 + 0.4 * Math.sin(t * 6)})`; ctx.lineWidth = Math.max(3, box.w * 0.01); ctx.setLineDash([box.w * 0.03, box.w * 0.02]);
        ctx.strokeRect(X(sx - sw / 2), Y(sy - sh / 2), sw * box.w, sh * box.h); ctx.restore();
      }
      // 板（wood_board の絵の切り出し）
      const bim = img('wood_board');
      const bw = sw * box.w, bh = sh * box.h;
      const bxp = X(B.x) - bw / 2, byp = Y(B.y) - bh / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = B.drag ? 18 : 6; ctx.shadowOffsetY = B.drag ? 10 : 3;
      if (bim) ctx.drawImage(bim, bim.naturalWidth * 0.2, bim.naturalHeight * 0.25, bim.naturalWidth * 0.6, bim.naturalHeight * 0.4, bxp, byp, bw, bh);
      else { ctx.fillStyle = '#d8b98a'; ctx.fillRect(bxp, byp, bw, bh); }
      ctx.restore();
      if (D.sub === 'screw' || D.sub === 'done') {
        // 前の床板との継ぎ目の木材（ビスはここに打つ）
        ctx.save(); ctx.fillStyle = 'rgba(120,80,40,.55)'; ctx.fillRect(bxp, byp, bw, bh * 0.07);
        ctx.strokeStyle = 'rgba(60,40,20,.8)'; ctx.lineWidth = 1.5; ctx.strokeRect(bxp, byp, bw, bh * 0.07); ctx.restore();
        C.screws.forEach(([u, v], i) => {
          const x = bxp + u * bw, y = byp + v * bh;
          const done = D.screwed.includes(i);
          const bolt = C.screwKind[i] === 'bolt';
          const isNext = D.screwed.length === i && D.sub === 'screw';
          if (bolt) {
            const r = box.w * 0.022;
            if (done) {
              // 座金（ワッシャー）＋六角ボルト
              ctx.save(); ctx.fillStyle = '#c7ccd3'; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#7b828c'; ctx.lineWidth = 1; ctx.stroke();
              ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; const px = x + Math.cos(a) * r * 0.8, py = y + Math.sin(a) * r * 0.8; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#555c66'; ctx.stroke(); ctx.restore();
            } else {
              // 純正フックのボルト穴（板にあけた穴から見える）
              ctx.save(); ctx.fillStyle = 'rgba(20,20,24,.85)'; ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = 'rgba(200,205,212,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
            }
          } else if (done) sprite('t_screw', x, y, box.w * 0.04, i * 1.3 + 0.4);
          else if (D._drv && D._drv.i === i) { const k = D._drv.k; sprite('t_screw', x, y, box.w * 0.04 * (1.45 - 0.45 * k), k * 14); }
          else { ctx.save(); ctx.strokeStyle = 'rgba(40,30,20,.75)'; ctx.lineWidth = 1.5; const k = box.w * 0.01; ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke(); ctx.restore(); }
          if (isNext) {
            ring(x, y, box.w * 0.045);
            const ny = v < 0.2 ? y + box.w * 0.085 : y - box.w * 0.06;
            ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0b1f4d'; ctx.lineWidth = 4; ctx.font = `900 ${Math.round(box.w * 0.045)}px Oswald,sans-serif`; ctx.textAlign = 'center';
            ctx.strokeText(String(i + 1), x, ny); ctx.fillText(String(i + 1), x, ny); ctx.restore();
          }
        });
        const dv = D._drv;
        if (dv && (!dv.done || performance.now() - dv.done < 260)) {
          const [u, v] = C.screws[dv.i]; const x = bxp + u * bw, y = byp + v * bh;
          const spin = !dv.done;
          // 進みの輪
          if (spin) { ctx.save(); ctx.strokeStyle = 'rgba(255,214,60,.95)'; ctx.lineWidth = Math.max(3, box.w * 0.009); ctx.beginPath(); ctx.arc(x, y, box.w * 0.05, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dv.k); ctx.stroke(); ctx.restore(); }
          // 木くず（ビス）・火花（ボルト）
          if (spin && Math.random() < 0.7) sparks.push({ x: x + (Math.random() - 0.5) * box.w * 0.02, y, vx: (Math.random() - 0.5) * 220, vy: -60 - Math.random() * 120, life: 0.45, age: 0, hot: false, dust: !dv.bolt });
          // ドライバー：先端をビスに当てて、上から押しつける（回っている間は小きざみにふるえる）
          const jx = spin ? (Math.random() - 0.5) * box.w * 0.006 : 0, lift = dv.done ? (performance.now() - dv.done) / 260 * box.w * 0.05 : 0;
          sprite('t_driver', x + jx, y - lift, box.w * 0.21, -Math.PI / 2 + (spin ? (Math.random() - 0.5) * 0.04 : 0), 0.03, 0.13);
        }
        drawDust(dt); drawSparks(dt);
      }
    }
  }
  // 測った長さの位置で切る（測り間違いはそのまま線に出る）
  function drawDust(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; if (!p.dust) continue;
      p.age += dt; if (p.age > p.life) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.fillStyle = `rgba(235,210,170,${1 - p.age / p.life})`; ctx.fillRect(p.x, p.y, 3, 3);
    }
  }

  function draw(phase, S, dt) {
    t += dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (phase === 'weld') drawWeld(S, dt);
    else if (phase === 'wood') drawWood(S, dt);
  }

  return {
    resize, draw, toBox, spark: (u, v, n) => spark(X(u), Y(v), n),
    setFinger(p) { finger = p; },
    screwFx(u, v, S) { const D = S.wood; const [sx, sy] = CONFIG.wood.slot; const bw = CONFIG.wood.slotW * box.w, bh = CONFIG.wood.slotH * box.h; D._drv = { x: X(sx) - bw / 2 + u * bw, y: Y(sy) - bh / 2 + v * bh, t }; },
    boardToBox(u, v) { const C = CONFIG.wood; return [C.slot[0] - C.slotW / 2 + u * C.slotW, C.slot[1] - C.slotH / 2 + v * C.slotH]; },
    get box() { return box; },
    BOARD, markY,
  };
}
