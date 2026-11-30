// 音：操作の音は効果音ラボ（se/ の mp3）。溶接・グラインダー・丸ノコ・ドライバーの作業の音は、その場で合成する
// iPhone は audio 要素の音量が効かないので、すべて Web Audio で鳴らす
let ctx = null, master = null, sfx = null, muted = false;
const buffers = {};
const FILES = ['tap', 'good', 'miss', 'clear', 'stamp', 'perfect', 'check', 'start', 'clap', 'car_engine', 'car_door', 'car_pass', 'drill', 'factory_amb', 'kira', 'lever', 'saw_cut', 'spark',
  'shakin', 'slam', 'impact_don', 'hero', 'switch', 'plug', 'toolbox', 'swing', 'blow', 'metal_hit', 'iron_plate'];
const VOL = { tap: 0.45, good: 0.6, miss: 0.55, clear: 0.7, stamp: 0.9, perfect: 0.6, check: 0.6, start: 0.7, clap: 0.6, car_engine: 0.7, car_door: 0.8, car_pass: 0.7, drill: 0.55, kira: 0.6, lever: 0.7, spark: 0.45, shakin: 0.55, slam: 0.75, impact_don: 0.8, hero: 0.6, switch: 0.9, plug: 0.9, toolbox: 0.7, swing: 0.6, blow: 0.75, metal_hit: 0.7, iron_plate: 0.55 };
let ambSrc = null, ambGain = null;
// BGM（3曲。使う場面になったら読みこむ）
const BGMS = ['bgm_main', 'bgm_work', 'bgm_end'];
let bgmNow = null, bgmWant = null, bgmSrc = null, bgmGain = null;
// 声（ポイントのセリフだけ）
const VOICES = ['v_intro0', 'v_intro_hs', 'v_intro_cr', 'v_hello', 'v_training', 'v_morning', 'v_start', 'v_call', 'v_kasou', 'v_weld', 'v_neya', 'v_shikaku', 'v_found', 'v_night', 'v_end'];
let voiceSrc = null, voiceWant = null;
// 声の速さ（1.0＝作ったまま）。少し早口にする（声の高さも少しだけ上がる）
const VOICE_RATE = 1.12;
const loops = {};
let noiseBuf = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
  sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
  const wake = () => { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); };
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(wake, 50); else stopAll(); });
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  try { const b = ctx.createBuffer(1, 1, 22050); const s0 = ctx.createBufferSource(); s0.buffer = b; s0.connect(ctx.destination); s0.start(0); } catch {}
  // 作業の音のもとになる雑音
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  VOICES.forEach(async (n) => {
    try {
      const r = await fetch(`voice/${n}.mp3`); if (!r.ok) return;
      buffers[n] = toMono(await new Promise(async (ok, ng) => ctx.decodeAudioData(await r.arrayBuffer(), ok, ng)));
      if (voiceWant && voiceWant.name === n && performance.now() < voiceWant.until) playVoice(n);
    } catch { /* 声なしでも遊べる（文字は画面に出る） */ }
  });
  if (bgmWant) loadBgm(bgmWant); // BGM は、いま流す曲だけ読む
  FILES.forEach(async (n) => {
    try {
      const r = await fetch(`se/${n}.mp3`); if (!r.ok) return;
      const ab = await r.arrayBuffer();
      buffers[n] = toMono(await new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)));
    } catch { /* 合成の音で代わりに鳴らす */ }
  });
  return ctx;
}

// ステレオの音はモノラルにして持つ（スマホのメモリを半分にする。聞こえ方はほぼ同じ）
function toMono(b) {
  if (!b || b.numberOfChannels < 2) return b;
  const m = ctx.createBuffer(1, b.length, b.sampleRate), o = m.getChannelData(0);
  const L = b.getChannelData(0), R = b.getChannelData(1);
  for (let i = 0; i < b.length; i++) o[i] = (L[i] + R[i]) * 0.5;
  return m;
}
// BGM：使う場面になったら読み、使い終わった曲は手放す（3曲を同時に持たない）
const bgmLoading = {};
async function loadBgm(n) {
  if (!ctx || buffers[n] || bgmLoading[n]) return;
  bgmLoading[n] = true;
  try {
    const r = await fetch(`se/${n}.mp3`); if (!r.ok) return;
    const ab = await r.arrayBuffer();
    buffers[n] = toMono(await new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)));
    if (bgmWant === n && bgmNow !== n) startBgm(n);
  } catch { /* BGMなしでも遊べる */ } finally { bgmLoading[n] = false; }
}
function tone(freq, dur, type = 'sine', vol = 0.25, slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(sfx); o.start(); o.stop(ctx.currentTime + dur + 0.02);
}
function play(name, rate = 1, dur = 0) {
  if (!ctx) return;
  const b = buffers[name];
  if (!b) { // 読み込めていない：合成の音
    const alt = { tap: [880, 0.06], good: [1320, 0.12], miss: [220, 0.18, 'square'], clear: [1046, 0.3], stamp: [160, 0.12, 'square'], perfect: [1760, 0.2], check: [1200, 0.05], start: [660, 0.25] }[name];
    if (alt) tone(alt[0], alt[1], alt[2] || 'sine', 0.2);
    return;
  }
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = VOL[name] ?? 0.7;
  s.connect(g).connect(sfx); s.start();
  if (dur) { g.gain.setValueAtTime(g.gain.value, ctx.currentTime + dur); g.gain.linearRampToValueAtTime(0, ctx.currentTime + dur + 0.08); s.stop(ctx.currentTime + dur + 0.1); }
  return true;
}

// 作業の音（鳴らしっぱなし。stop で止める）
function startLoop(name) {
  if (!ctx || loops[name]) return;
  if (name === 'saw' && buffers.saw_cut) {
    const src = ctx.createBufferSource(); src.buffer = buffers.saw_cut; src.loop = true; src.loopStart = 0.3; src.loopEnd = Math.min(buffers.saw_cut.duration, 3.5); src.playbackRate.value = 1.25;
    const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 0.1);
    src.connect(g).connect(sfx); src.start(0, 0.3);
    loops[name] = { g, nodes: [src] };
    return;
  }
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const g = ctx.createGain(); g.gain.value = 0;
  const nodes = [src, g];
  if (name === 'arc') {
    // 溶接：バチバチとはじける高い雑音
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.7;
    const crackle = ctx.createGain(); crackle.gain.value = 0.5;
    src.connect(bp).connect(crackle).connect(g);
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 37;
    const lg = ctx.createGain(); lg.gain.value = 0.35; lfo.connect(lg).connect(crackle.gain); lfo.start();
    nodes.push(bp, crackle, lfo);
    g.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.05);
  } else if (name === 'grinder' || name === 'saw') {
    // 回る刃：うなる音＋こする雑音
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = name === 'saw' ? 190 : 260;
    o.frequency.linearRampToValueAtTime(name === 'saw' ? 230 : 330, ctx.currentTime + 0.4);
    const og = ctx.createGain(); og.gain.value = 0.12; o.connect(og).connect(g); o.start();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = name === 'saw' ? 1500 : 2500;
    const ng = ctx.createGain(); ng.gain.value = 0.35; src.connect(hp).connect(ng).connect(g);
    nodes.push(o, og, hp, ng);
    g.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.15);
  } else if (name === 'tape') {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 2;
    src.connect(bp).connect(g); nodes.push(bp);
    g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.05);
  }
  g.connect(sfx); src.start();
  loops[name] = { g, nodes };
}
function stopLoop(name) {
  const L = loops[name]; if (!L || !ctx) return;
  delete loops[name];
  L.g.gain.cancelScheduledValues(ctx.currentTime);
  L.g.gain.setValueAtTime(L.g.gain.value, ctx.currentTime);
  L.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12);
  setTimeout(() => L.nodes.forEach((n) => { try { n.stop?.(); n.disconnect(); } catch {} }), 200);
}
function startBgm(name) {
  if (!ctx || !buffers[name]) return;
  if (bgmSrc) { const s0 = bgmSrc, g0 = bgmGain; g0.gain.cancelScheduledValues(ctx.currentTime); g0.gain.setValueAtTime(g0.gain.value, ctx.currentTime); g0.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.9); setTimeout(() => { try { s0.stop(); } catch {} }, 1000); }
  bgmSrc = ctx.createBufferSource(); bgmSrc.buffer = buffers[name]; bgmSrc.loop = true;
  bgmGain = ctx.createGain(); bgmGain.gain.value = 0; bgmGain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 1.2);
  bgmSrc.connect(bgmGain).connect(master); bgmSrc.start();
  bgmNow = name;
  setTimeout(() => { BGMS.forEach((n) => { if (n !== bgmNow && n !== bgmWant) delete buffers[n]; }); }, 1500); // 前の曲を手放す
}
function playVoice(name) {
  stopVoice();
  const b = buffers[name]; if (!b) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = VOICE_RATE;
  const g = ctx.createGain(); g.gain.value = 1.0;
  s.connect(g).connect(master); s.start();
  voiceSrc = s; voiceWant = null;
  // 声の間は BGM を小さく
  if (bgmGain) { bgmGain.gain.cancelScheduledValues(ctx.currentTime); bgmGain.gain.setValueAtTime(bgmGain.gain.value, ctx.currentTime); bgmGain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.25); }
  s.onended = () => { if (voiceSrc === s) { voiceSrc = null; if (bgmGain) bgmGain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.6); } };
}
function stopVoice() {
  if (!voiceSrc) return;
  const s0 = voiceSrc; voiceSrc = null;
  try { s0.stop(); } catch {}
  // 途中で止めたときも BGM の音量を元にもどす（最後まで聞かずに進む人が多い）
  if (bgmGain && ctx) { bgmGain.gain.cancelScheduledValues(ctx.currentTime); bgmGain.gain.setValueAtTime(bgmGain.gain.value, ctx.currentTime); bgmGain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.5); }
}
function stopAll() { Object.keys(loops).forEach(stopLoop); }

// 触ったときの小さな音（その場で合成）。触るたびに手ごたえが返ってくるように
function burstNoise(t0, dur, freq, q, vol, type = 'bandpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(sfx); src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.02);
}
function toneAt(t0, freq, dur, type, vol, slide = 0) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(sfx); o.start(t0); o.stop(t0 + dur + 0.02);
}
// 本物の効果音（効果音ラボ）があればそれを使い、合成の音は重ねる・代わりにする
const REAL = {
  click: () => play('switch'),
  plug: () => play('plug'),
  rattle: () => play('toolbox', 1.1 + Math.random() * 0.2, 0.42),
  firm: () => play('metal_hit', 0.9 + Math.random() * 0.15),
  thud: () => play('blow'),
  whoosh: () => play('swing', 1.1),
  torque: () => { const ok = play('switch', 0.75); play('iron_plate', 1.4, 0.18); return ok; },
  slam: () => play('slam'),
  shakin: () => play('shakin'),
  impact: () => play('impact_don'),
  hero: () => play('hero'),
  clank: () => play('iron_plate', 1 + Math.random() * 0.2, 0.5),
};
const SFX = {
  ratchet: (t) => { burstNoise(t, 0.025, 5200, 9, 0.5); toneAt(t, 2600, 0.02, 'square', 0.05); }, // レンチの「カチ」
  torque: (t) => { burstNoise(t, 0.04, 3800, 6, 0.9); toneAt(t, 1900, 0.05, 'square', 0.12); burstNoise(t + 0.05, 0.05, 2600, 5, 0.6); toneAt(t, 120, 0.12, 'sine', 0.35); }, // トルクレンチの「カチッ！」
  rattle: (t) => { for (let i = 0; i < 5; i++) burstNoise(t + i * 0.035 + Math.random() * 0.01, 0.03, 700 + Math.random() * 900, 6, 0.55); }, // ガタガタ
  firm: (t) => { toneAt(t, 95, 0.12, 'sine', 0.35); burstNoise(t, 0.05, 400, 1, 0.25, 'lowpass'); }, // ゴン（びくともしない）
  thud: (t) => { toneAt(t, 70, 0.25, 'sine', 0.6, -30); burstNoise(t, 0.12, 300, 1, 0.45, 'lowpass'); }, // ドスン
  click: (t) => { toneAt(t, 1800, 0.018, 'square', 0.12); burstNoise(t, 0.02, 4000, 3, 0.35); }, // スイッチの「パチッ」
  plug: (t) => { burstNoise(t, 0.03, 2400, 5, 0.7); toneAt(t + 0.01, 900, 0.05, 'triangle', 0.18); toneAt(t + 0.06, 1400, 0.06, 'triangle', 0.15); }, // コネクタの「カチャッ」
  whoosh: (t) => { const src = ctx.createBufferSource(); src.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.3); const g = ctx.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); src.connect(f).connect(g).connect(sfx); src.start(t); src.stop(t + 0.4); },
  pop: (t) => { toneAt(t, 520, 0.09, 'sine', 0.22, 700); },
  tick: (t) => { toneAt(t, 2400, 0.015, 'sine', 0.06); }, // ふれたときの小さな「ピッ」
  rise: (t) => { toneAt(t, 300, 0.45, 'triangle', 0.12, 900); toneAt(t + 0.05, 600, 0.4, 'sine', 0.08, 1200); }, // 期待が高まる「シュイーン」
  creak: (t) => { toneAt(t, 180, 0.18, 'sawtooth', 0.05, 60); burstNoise(t, 0.15, 900, 8, 0.15); }, // ギシッ
};

export const audio = {
  unlock() { ensure(); },
  // 合成の小さな音（名前は SFX を見る）
  sfx(name, delay = 0) {
    if (!ctx || muted) return;
    const go = () => { try { if (REAL[name] && REAL[name]()) { if (name === 'torque' && SFX.torque) SFX.torque(ctx.currentTime); return; } if (SFX[name]) SFX[name](ctx.currentTime); } catch { /* 鳴らなくても遊べる */ } };
    if (delay > 0) setTimeout(go, delay * 1000); else go();
  },
  play,
  tone,
  loop(name, on) { if (on) startLoop(name); else stopLoop(name); },
  stopAll,
  // ドライバーで ビスを締める「ギュイッ」（本物の電動ドリルの音を短く）
  driver() { if (!ctx) return; if (!play('drill', 1.15, 0.45)) { tone(320, 0.22, 'sawtooth', 0.12, 260); setTimeout(() => tone(140, 0.06, 'square', 0.15), 200); } },
  // 工場の遠い機械の音（作業の場面だけ、小さく）
  ambient(on) {
    if (!ctx) return;
    if (on && !ambSrc && buffers.factory_amb) {
      ambSrc = ctx.createBufferSource(); ambSrc.buffer = buffers.factory_amb; ambSrc.loop = true;
      ambGain = ctx.createGain(); ambGain.gain.value = 0; ambGain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 1);
      ambSrc.connect(ambGain).connect(sfx); ambSrc.start();
    } else if (!on && ambSrc) {
      const s0 = ambSrc, g0 = ambGain; ambSrc = null; ambGain = null;
      g0.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6); setTimeout(() => { try { s0.stop(); } catch {} }, 700);
    }
  },
  // 仮付けの「ジッ」
  zap() {
    if (!ctx) return;
    if (play('spark', 1.3, 0.35)) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2800;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.4, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    src.connect(bp).connect(g).connect(sfx); src.start(); src.stop(ctx.currentTime + 0.3);
  },
  // BGMを切りかえる（読みこみ中なら、読みこめたときに鳴らす）
  // 声を鳴らす（読みこみ中なら、2秒以内に読みこめたら鳴らす）。null で止める
  voice(name) { if (!ctx) return; if (!name) { stopVoice(); voiceWant = null; return; } if (buffers[name]) playVoice(name); else voiceWant = { name, until: performance.now() + 2000 }; },
  get bgmLevel() { return bgmGain ? bgmGain.gain.value : null; }, // テスト用
  bgm(name) { bgmWant = name; if (!ctx || bgmNow === name) return; if (buffers[name]) startBgm(name); else loadBgm(name); },
  setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 1; if (m) stopAll(); },
  get muted() { return muted; },
};
