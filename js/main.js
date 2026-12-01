// TECS FACTORY：画面（ルールは logic.js、3Dは car3d.js、溶接・木工の絵は stage2d.js）
// URL：?ts=3（3倍速）、?seed=1（毎回同じ）、?scene=6（その場面から）、?route=career、?q=low（軽い3D）
import { CONFIG, FLOW, CARDS, CARD_ORDER, PARTS, SLOTS, PPE, POINTS, HOW, FITS, REQ, TEST, BACKGROUNDS, createGame, seededRandom } from './logic.js';
import { audio } from './audio.js';
import { SITE } from './config.js';
import { createStage2D, preload2d } from './stage2d.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const TS = Math.max(0.1, Number(params.get('ts')) || 1);
const SEED = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 1e9);
const LOW = params.get('q') === 'low';

const frame = $('#frame'), bgEl = $('#bg'), ui = $('#ui'), marks = $('#marks'), fx = $('#fx');
const c3 = $('#three'), c2 = $('#c2d');
let game = createGame({ config: CONFIG, random: seededRandom(SEED) });
let S = game.state, A = game.actions;
let car = null; // 3D（読みこめなければ null。そのときは目印をボタンの一覧にする）
const st2 = createStage2D(c2);

const NAMES = { makabe: '真壁 先輩（本社工場 溶接部門）', hinata: '日向 先輩（寝屋川工場 整備士）', me: 'キミ', narr: '', sales: '営業', dealer: '販売店の担当さん' };
const BG = { ceremony: 'bg_ceremony', training: 'bg_training', morning: 'bg_morning', office: 'bg_office', factory: 'bg_factory', lunch: 'bg_lunch', neya: 'bg_neya', break: 'bg_break', evening: 'bg_evening', nightwork: 'bg_nightwork' };
const STAGE_NAME = { plan: '① 依頼書と装備', weld: '② 溶接：棚の骨組み', wood: '③ 木工：荷室の床', inspect: '④ 寝屋川工場で点検', final: '⑤ 完成検査・納車' };
const CARD_IMG = { kasou: 'kv_p', dealer: 'hp_company', bumon: 'bg_factory', neya: 'bg_neya', anzen: 'bg_morning', mikeiken: 'bg_training', kenshu: 'bg_training', bonus: 'bg_lunch', yasumi: 'bg_evening', ryokou: 'bg_break', chuto: 'bg_break', shikaku: 'bg_training', nagaku: 'bg_neya', kengaku: 'bg_factory', tsukin: 'bg_evening', camper: 'camper' };
const FIT_IMG = { weld: 'bg_factory', wood: 'bg_factory', inspect: 'bg_neya', plan: 'bg_office' };

// ---------- 画面の大きさ ----------
let land = false;
function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  land = vw > vh * 1.1;
  const u = land ? Math.min(vh * (vh < 520 ? 0.8 : 0.6), vw * 0.42) / 100 : Math.min(vw, vh * 0.56) / 100; // 横向きスマホ（高さが低い）は文字とボタンを大きめに
  document.documentElement.style.setProperty('--u', `${u}px`);
  document.documentElement.classList.toggle('land', land);
  document.documentElement.classList.toggle('short', !land && vh / (u * 100) < 1.9);
  car?.resize(vw, vh);
  st2.resize(vw, vh, land, u * 20);
}
window.addEventListener('resize', layout);
layout();
// 上の帯（HUD）の高さを CSS に知らせる：コンボ・得意バッジの行の下にパネルを置くため（帯が2行になっても重ならない）
try { new ResizeObserver(() => { document.documentElement.style.setProperty('--hudH', `${$('#hud').offsetHeight}px`); }).observe($('#hud')); } catch { /* 古いブラウザは決まった高さで */ }

// ---------- 小さな道具 ----------
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// ---------- 手ごたえ（触るたびに、音・動き・ふるえが返ってくる）----------
document.addEventListener('pointerdown', (e) => {
  if (!frame.contains(e.target)) return;
  touched = true;
  ripple(e.clientX, e.clientY);
  if (e.target.closest('.btn, .card-part, .chip, .mk, .opt, .btn-start, .choice button')) buzz(8);
}, { passive: true, capture: true });
let touched = false; // 一度も触っていないうちは、ふるわせない（ブラウザが止める）
function buzz(p) { if (!touched) return; try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* ふるえない端末もある */ } }
function framePt(x, y) { const r = frame.getBoundingClientRect(); return [x - r.left, y - r.top]; }
// 火花・星・ほこりが飛び散る（x, y は画面の位置）
function burst(x, y, n = 12, kind = 'spark', spread = 1) {
  const [fx0, fy0] = framePt(x, y);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = (28 + Math.random() * 70) * spread;
    const el = document.createElement('i'); el.className = 'bp ' + kind;
    el.style.left = fx0 + 'px'; el.style.top = fy0 + 'px';
    el.style.setProperty('--dx', Math.cos(a) * d + 'px'); el.style.setProperty('--dy', Math.sin(a) * d + 'px');
    el.style.animationDelay = Math.random() * 60 + 'ms';
    fx.appendChild(el); setTimeout(() => el.remove(), 800);
  }
}
// 指が触れた所に広がる輪
function ripple(x, y, cls = '') { const [a, b] = framePt(x, y); const el = h(`<i class="rp ${cls}" style="left:${a}px;top:${b}px"></i>`); fx.appendChild(el); setTimeout(() => el.remove(), 600); }
// その場所に、大きな文字（ガタッ！・カチッ！など）
function popAt(x, y, text, cls = 'good') { const [a, b] = framePt(x, y); const el = h(`<div class="popat ${cls}" style="left:${a}px;top:${b}px">${esc(text)}</div>`); fx.appendChild(el); setTimeout(() => el.remove(), 900); }
function shakeFrame(big = false) { frame.classList.remove('shake', 'shakeBig'); void frame.offsetWidth; frame.classList.add(big ? 'shakeBig' : 'shake'); }
const at = (px, py) => { const r = frame.getBoundingClientRect(); return [r.left + r.width * px / 100, r.top + r.height * py / 100]; };
function centerOf(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

function pop(text, cls = 'good', x = 50, y = 45) { const el = h(`<div class="pop ${cls}" style="left:${x}%;top:${y}%">${esc(text)}</div>`); fx.appendChild(el); setTimeout(() => el.remove(), 1100); }
function confetti(n = 30) {
  const cols = ['#ffc61a', '#0a4fd6', '#3d8bff', '#22b573', '#fff'];
  for (let i = 0; i < n; i++) { const el = h(`<i class="confetti" style="left:${Math.random() * 100}%;background:${cols[i % 5]};animation-duration:${1.4 + Math.random() * 1.4}s;animation-delay:${Math.random() * 0.3}s"></i>`); fx.appendChild(el); setTimeout(() => el.remove(), 3300); }
}
function setBg(name, plain = false) {
  if (S && S.phase !== 'title') bgEl.classList.remove('kenburns');
  bgEl.style.backgroundSize = '';
  frame.style.background = '';
  bgEl.style.backgroundImage = name ? `url(img/${name}.webp)` : 'none';
  bgEl.classList.toggle('plain', plain);
}
function face(who, f = 'normal') { return `img/${who}_${f === 'kind' ? 'smile' : f === 'yoshi' ? 'smile' : f}.webp`; }
function starHtml(n) { return `<div class="stars">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</div>`; }
const tapSound = () => audio.play('tap');

// ---------- 先輩のひとこと ----------
const senEl = $('#senpai');
let senUntil = 0, senKey = null;
function showSenpai(s) {
  if (!s) return;
  const key = s.t + s.text;
  if (key === senKey) return;
  senKey = key;
  $('#senpai-face').style.backgroundImage = `url(${face(s.who, s.face).replace('img/', 'img/face_')})`; /* 丸の中は顔だけを切り出した絵 */
  $('#senpai-text').textContent = s.text;
  senEl.className = 'senpai p-' + S.phase + (s.face === 'stop' ? ' stop' : '') + (s.who === 'hinata' ? ' hinata' : '') + (['plan', 'weld'].includes(S.phase) || (S.phase === 'final' && !S.final.open) || (S.phase === 'wood' && ['measure', 'guide', 'cut', 'stop'].includes(S.wood.sub)) ? ' low' : '') /* 板をはめる・ビスを打つときは上に出す（板にかからないように） */;
  senEl.hidden = false; senEl.classList.remove('away');
  void senEl.offsetWidth; senEl.style.animation = 'none'; void senEl.offsetWidth; senEl.style.animation = '';
  senUntil = performance.now() + (2200 + s.text.length * 70) / TS;
}

// ---------- 3D の準備 ----------
let car3dPromise = null;
function ensure3D() {
  if (!car3dPromise) {
    car3dPromise = import('./car3d.js').then((m) => {
      const c = m.createCar3D(c3, { low: LOW });
      c.resize(window.innerWidth, window.innerHeight);
      return c.ready.then(() => { car = c; return car; }); // 形（Blender の glb）を読みこみ終わってから使う
    }).catch((e) => { console.warn('3D を使えません（2Dのボタンで遊べます）', e); car = null; return null; });
  }
  return car3dPromise;
}

// ---------- 場面をつくる ----------
let cur = { phase: null, step: -1 };
let view = {}; // その場面の部品
// 作業の始まりのカットイン（工場の黄色×黒のしま・金属の文字）。指の操作はじゃましない
// [番号, 場所, 部門・仕事, 英語, これからする仕事]
const CUTIN = {
  plan: ['01', '本社 事務所', '見積・図面の仕事', 'ORDER & DESIGN', '依頼書を読んで装備を決め、図面にする'],
  weld: ['02', '本社工場', '溶接部門', 'WELDING', '荷室の棚の骨組みを、溶接でつくる'],
  wood: ['03', '本社工場', '木工部門', 'WOODWORK', '荷室の床板を、測って・切って・留める'],
  inspect: ['04', '寝屋川工場', '整備士の仕事', 'INSPECTION', 'リフトで上げた車を、1台ずつ点検する'],
  final: ['05', '本社工場', '営業の完成検査', 'FINAL CHECK', '依頼書どおりか確かめて、販売店に納車する'],
};
function showSkillLive() {
  const o = perkInfo(); if (!o) return;
  const el = h(`<div class="cutin skill"><div class="ci-band"><span class="ci-no"><small>SKILL</small><b>!!</b></span><div class="ci-txt"><small>${esc(o.label === 'その他' ? 'キミ' : o.label)}の経験が生きた</small><h2>${esc(o.skill)}</h2><p>ボーナス +200点</p></div></div></div>`);
  fx.appendChild(el);
  audio.sfx('whoosh'); setTimeout(() => { audio.sfx('shakin'); buzz([20, 30, 50]); const b = el.querySelector('.ci-no'); if (b) burst(...centerOf(b), 20, 'star', 1.5); }, 260 / TS);
  setTimeout(() => el.remove(), 2600 / TS);
}
function showCutin(phase) {
  const c = CUTIN[phase]; if (!c) return;
  const el = h(`<div class="cutin"><div class="ci-band"><span class="ci-no"><small>STAGE</small><b>${c[0]}</b></span><div class="ci-txt"><small>${esc(c[3])}</small><span class="ci-place">${esc(c[1])}</span><h2>${esc(c[2])}</h2><p>${esc(c[4])}</p>${A.perk(phase) ? `<p class="ci-perk">得意スキル「${esc(perkInfo().skill)}」が生きる作業！</p>` : ''}</div></div></div>`);
  fx.appendChild(el);
  audio.sfx('whoosh');
  setTimeout(() => audio.sfx('shakin'), 520 / TS);
  setTimeout(() => { audio.sfx('slam'); buzz(20); const b = el.querySelector('.ci-no'); if (b) burst(...centerOf(b), 14, 'spark', 1.2); }, 260 / TS);
  setTimeout(() => el.remove(), 1700 / TS);
}
function build() {
  cur = { phase: S.phase, step: S.step };
  ui.innerHTML = ''; marks.innerHTML = ''; view = {};
  senEl.hidden = true; senKey = null;
  c3.classList.remove('on'); c2.classList.remove('on');
  $('#hud').hidden = !['plan', 'weld', 'wood', 'inspect', 'final'].includes(S.phase);
  const f = FLOW[S.step];
  if (f.clock) $('#clock').textContent = f.clock;
  if (STAGE_NAME[S.phase]) $('#stage-name').textContent = STAGE_NAME[S.phase];
  $('#score').textContent = S.score.pts.toLocaleString(); updateCombo(false);
  audio.stopAll();
  audio.ambient(['plan', 'weld', 'wood', 'inspect', 'final'].includes(S.phase));
  if (S.phase !== 'title') audio.bgm(['plan', 'weld', 'wood', 'inspect', 'final'].includes(S.phase) ? 'bgm_work' : ['result', 'cards', 'recruit'].includes(S.phase) ? 'bgm_end' : 'bgm_main');
  ({ title: buildTitle, select: buildSelect, talk: buildTalk, plan: buildPlan, weld: buildWeld, wood: buildWood, inspect: buildInspect, final: buildFinal, result: buildResult, cards: buildCards, recruit: buildRecruit }[S.phase])();
  if (CUTIN[S.phase] && !new URLSearchParams(location.search).has('nocut')) showCutin(S.phase);
  if (CUTIN[S.phase] && A.perk(S.phase)) { const o = perkInfo(); ui.appendChild(h(`<div class="perkbadge"><i>得意</i>${esc(o.skill)}<b>×1.3</b></div>`)); }
}

// タイトル
function buildTitle() {
  setBg(land ? 'kv_l' : 'kv_p');
  bgEl.classList.add('kenburns'); // 背景がゆっくり寄っていく
  const el = h(`<section class="title">
    <div class="title-head">
      <div class="company"><img src="img/logo.png" alt="株式会社トヨタテックス大阪"><small>大阪トヨペットグループ</small></div>
      <p class="kicker"><span>仕事体感ゲーム</span></p>
      <h1 class="logotype"><span class="l1">TECS</span><span class="l2">FACTORY</span></h1>
      <p class="tagline">依頼書1枚から、<br>世界に1台の“はたらくクルマ”をつくれ</p>
    </div>
    <div class="sparks"></div>
    <div class="foot">
      <button class="btn-start" id="start"><b>START</b><span>スタート</span></button>
      <p class="note">約5分・音が出ます（右下で消せます）</p>
    </div>
  </section>`);
  // 溶接の火花が少しだけ舞う（車の荷室のあたり）
  const sp = el.querySelector('.sparks');
  for (let i = 0; i < 14; i++) sp.appendChild(h(`<i style="left:${(land ? 62 : 38) + Math.random() * 22}%;top:${(land ? 55 : 62) + Math.random() * 10}%;--dx:${(Math.random() - 0.5) * 120}px;--dy:${40 + Math.random() * 90}px;animation-delay:${Math.random() * 3}s;animation-duration:${0.8 + Math.random() * 0.9}s"></i>`));
  ui.appendChild(el);
  $('#start').onclick = () => { bgEl.classList.remove('kenburns'); audio.unlock(); audio.play('start'); audio.bgm('bgm_main'); A.start(); ensure3D(); preload2d(); };
}
// 入り方
function buildSelect() {
  setBg('bg_ceremony');
  ui.appendChild(h(`<section class="select">
    <h2>キミは、どうやって<br>入社した？</h2>
    <div class="opts">
      <button class="opt" data-r="hs"><span class="ic">高校<br>卒業</span><span><b>高校を卒業して入社</b><small>春から社会人1年目。車は好き。溶接も整備もはじめて。</small></span></button>
      <button class="opt" data-r="career"><span class="ic">転職</span><span><b>転職して入社</b><small>前の仕事は車と関係なし。資格もない。でも手を動かす仕事がしたい。</small></span></button>
    </div>
  </section>`));
  ui.querySelectorAll('.opt').forEach((b) => { b.onclick = () => { tapSound(); A.select(b.dataset.r); if (S.route) showBackground(); }; });
}
// 入り方を選んだら、次に「自分のこと」を1つ選ぶ（作業のどこかで、その経験が生きる）
function showBackground() {
  const B = BACKGROUNDS[S.route];
  const sec = ui.querySelector('.select');
  sec.innerHTML = `<h2>${esc(B.q)}</h2><p class="bgnote">選んだことが、仕事のどこかで生きるかも</p><div class="opts bgopts">${Object.entries(B.opts).map(([id, o]) => `<button class="opt" data-b="${id}"><span><b>${esc(o.label)}</b></span></button>`).join('')}</div>`;
  sec.querySelectorAll('.opt').forEach((b) => { b.onclick = () => { tapSound(); showSkillCard(b.dataset.b); }; });
}
function showSkillCard(id) {
  const o = BACKGROUNDS[S.route].opts[id];
  const sec = ui.querySelector('.select');
  sec.innerHTML = `<div class="skillcard"><small>SKILL GET</small><p class="from">「${esc(o.label)}」を選んだキミの得意スキル</p><h2>${esc(o.skill)}</h2><p class="eff">${esc(o.desc)}</p><p class="bonus">その作業の点が <b>×1.3</b></p></div><button class="opt go"><span><b>これでいく！</b></span></button><button class="back">選び直す</button>`;
  audio.sfx('shakin'); buzz([20, 30, 40]);
  setTimeout(() => { const c = sec.querySelector('.skillcard'); if (c) burst(...centerOf(c), 22, 'star', 1.5); }, 120);
  sec.querySelector('.go').onclick = () => { tapSound(); audio.sfx('whoosh'); A.background(id); };
  sec.querySelector('.back').onclick = () => { tapSound(); showBackground(); };
}
const perkInfo = () => (S.route && S.bgPick ? BACKGROUNDS[S.route].opts[S.bgPick] : null);
const bgLabel = () => (S.route && S.bgPick ? BACKGROUNDS[S.route].opts[S.bgPick].label : '');
// 会話の {bg} を選んだ経歴に置きかえる（「その他」のときは自然な言い方に）
function bgText(s) {
  if (S.bgPick === 'other') s = s.replace('好きだった授業は「{bg}」。', '好きな授業は、いろいろあった。').replace('前の仕事は「{bg}」。', '前の仕事は、車とは関係のない仕事。').replace('{bg}の経験も', '前の仕事の経験も');
  return s.replaceAll('{bg}', bgLabel());
}
// 会話
function buildTalk() {
  const el = h(`<section class="talk">
    <div class="tapzone"></div>
    <img class="chara" alt="" hidden>
    <div class="clockbadge" hidden></div>
    <div class="box"><span class="name"></span><p class="text"></p><div class="call" hidden></div><div class="choices" hidden></div><span class="next">▼</span></div>
  </section>`);
  ui.appendChild(el);
  view = { el, chara: el.querySelector('.chara'), name: el.querySelector('.name'), text: el.querySelector('.text'), call: el.querySelector('.call'), choices: el.querySelector('.choices'), next: el.querySelector('.next'), clock: el.querySelector('.clockbadge'), lineKey: null, typed: 0, full: '' };
  const adv = () => {
    if (view.typed < view.full.length) { view.typed = view.full.length; view.text.textContent = view.full; return; }
    const L = game.curLine();
    if (!L || L.call || L.choice) return;
    tapSound(); A.tap();
  };
  el.querySelector('.tapzone').onclick = adv;
  el.querySelector('.box').onclick = (e) => { if (e.target.closest('button')) return; adv(); };
  updateTalk(0);
}
function updateTalk(dt) {
  const L = game.curLine();
  if (!L) return;
  const key = `${S.talk.id}:${S.talk.extra ? 'x' : ''}${S.talk.i}`;
  if (key !== view.lineKey) {
    view.lineKey = key;
    audio.voice(L.voice || null); // ポイントのセリフだけ声がつく
    if (L.bg) setBg(BG[L.bg]);
    if (L.who === 'makabe' || L.who === 'hinata') {
      const src = face(L.who, L.face);
      if (view.chara.getAttribute('src') !== src) { view.chara.src = src; view.chara.classList.remove('enter'); void view.chara.offsetWidth; view.chara.classList.add('enter'); }
      view.chara.hidden = false;
    } else view.chara.hidden = true;
    view.name.textContent = NAMES[L.who] || '';
    view.name.className = 'name ' + L.who;
    view.name.hidden = !NAMES[L.who];
    view.full = bgText(L.text || ''); view.typed = 0; view.text.textContent = '';
    view.text.className = 'text' + (L.who === 'narr' ? ' narr' : '');
    if (L.clock !== undefined) { view.clock.textContent = L.clock; view.clock.hidden = !L.clock; }
    view.call.hidden = !L.call; view.call.innerHTML = '';
    if (L.call) {
      const b = h(`<button class="btn pulse">${esc(L.call)}</button>`);
      b.onclick = (e) => { e.stopPropagation(); audio.play('clap'); pop('ヨシ！', 'perfect', 50, 40); A.tap(); };
      view.call.appendChild(b);
    }
    view.choices.hidden = !L.choice; view.choices.innerHTML = '';
    if (L.choice) {
      view.full = '先輩に、聞いてみよう。';
      L.choice.forEach((c) => {
        const b = h(`<button class="btn blue small${S.asked.includes(c.id) ? ' done' : ''}">${esc(c.label)}</button>`);
        b.onclick = (e) => { e.stopPropagation(); if (S.asked.includes(c.id)) return; tapSound(); A.choose(c.id); };
        view.choices.appendChild(b);
      });
      if (S.asked.length) {
        const g = h('<button class="btn small">午後の仕事へ</button>');
        g.onclick = (e) => { e.stopPropagation(); tapSound(); A.choose('go'); };
        view.choices.appendChild(g);
      }
    }
    view.next.hidden = !!(L.call || L.choice);
  }
  if (view.typed < view.full.length) {
    view.typed = Math.min(view.full.length, view.typed + dt * 45);
    view.text.textContent = view.full.slice(0, Math.floor(view.typed));
  }
}

// ---------- ① 依頼書・装備 ----------
function buildPlan() {
  setBg(null, true);
  frame.style.background = 'radial-gradient(ellipse at 50% 55%, #163a80 0%, #0b1f4d 55%, #050d24 100%)';
  bgEl.style.backgroundImage = 'linear-gradient(rgba(120,170,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(120,170,255,.08) 1px, transparent 1px)';
  bgEl.style.backgroundSize = '28px 28px';
  start3D('cad', { parts: S.plan.done });
  const order = h(`<div class="panel order"><h3>依頼書 <small>ハイエース／道路工事会社さま（販売店より）</small></h3><ul>${CONFIG.plan.needs.map((id) => `<li data-id="${id}"><i></i><span><em class="need">${esc(PARTS[id].need)}</em><b></b></span></li>`).join('')}</ul></div>`);
  const tray = h(`<div class="tray">${S.plan.order.map((id) => `<button class="card-part" data-id="${id}"><img src="img/p_${id}.webp" alt=""><b>${esc(PARTS[id].name)}</b></button>`).join('')}</div>`);
  ui.append(order, tray, h('<p class="rotate-tip pass">指でなぞると、車が回るよ</p>'));
  // 部品カードは、車の光る場所までドラッグして取り付けられる（タップ→場所をタップ でもできる）
  tray.querySelectorAll('.card-part').forEach((b) => bindPartDrag(b));
  tray.querySelectorAll('.card-part').forEach((b) => { b.onclick = () => { if (b._dragged) { b._dragged = false; return; } tapSound(); const id = b.dataset.id; if (S.plan.holding === id) A.slot('cancel'); else { if (S.plan.holding) A.slot('cancel'); A.pick(id); } if (S.plan.holding) car?.setGhost(S.plan.holding); else car?.setGhost(null); if (!CONFIG.plan.needs.includes(id)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }; });
  view = { order, tray, slotMarks: makeMarks(Object.keys(SLOTS).map((k) => ({ id: 'slot_' + k, label: SLOTS[k], on: () => { tapSound(); A.slot(k); if (!S.plan.holding) car?.setGhost(null); } }))) };
  updatePlan();
}
function updatePlan() {
  const P = S.plan;
  view.order.querySelectorAll('li').forEach((li) => { const ok = P.done.includes(li.dataset.id); li.classList.toggle('ok', ok); li.querySelector('i').textContent = ok ? '✓' : ''; li.querySelector('b').textContent = ok ? PARTS[li.dataset.id].name : ''; /* 決めた行は部品の名前だけの1行に縮める（車が隠れないように） */ });
  view.tray.querySelectorAll('.card-part').forEach((b) => { b.classList.toggle('used', P.done.includes(b.dataset.id)); b.classList.toggle('held', P.holding === b.dataset.id); });
  const showSlots = P.sub === 'slot';
  view.slotMarks.forEach((m) => { m.show = showSlots; m.el.classList.toggle('hint', showSlots && A.perk('plan') && P.holding && m.id === 'slot_' + PARTS[P.holding].slot); });
  $('#stage-guide').textContent = P.sub === 'pick' ? '困りごとに合う部品を、下から選ぼう' : P.sub === 'slot' ? `${PARTS[P.holding].name}を付ける場所をタップ（見えない場所は、車を回すと出てくる）` : P.sub === 'stamp' ? '図面にハンコを押そう' : '図面OK！';
  if (P.sub === 'stamp' && !view.stampBtn) {
    view.stampBtn = h('<div class="bottom-bar act"><button class="btn pulse">確認のハンコを押す</button></div>');
    view.stampBtn.querySelector('button').onclick = () => {
      audio.play('stamp'); A.stamp();
      const s = h('<img src="img/stamp.webp" alt="" style="position:absolute;right:6%;top:-10%;width:30%;transform:rotate(-12deg);animation:popIn .2s">');
      view.order.appendChild(s); view.stampBtn.remove();
    };
    view.tray.remove();
    ui.appendChild(view.stampBtn);
  }
}

function bindPartDrag(b) {
  let start = null, ghost = null;
  b.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; b._dragged = false; });
  b.addEventListener('pointermove', (e) => {
    if (!start || !(e.buttons & 1 || e.pointerType !== 'mouse')) return;
    if (!ghost && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) {
      const id = b.dataset.id;
      if (S.plan.sub !== 'pick' && S.plan.holding !== id) { if (S.plan.holding) A.slot('cancel'); }
      if (S.plan.holding !== id) A.pick(id);
      if (S.plan.holding !== id) { start = null; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); b._dragged = true; return; } // 依頼書にない部品
      car?.setGhost(id); b._dragged = true;
      ghost = h(`<img class="drag-ghost" src="img/p_${id}.webp" alt="">`); document.body.appendChild(ghost);
      try { b.setPointerCapture(e.pointerId); } catch {}
    }
    if (ghost) { ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px`; }
  });
  const end = (e) => {
    if (ghost) {
      ghost.remove(); ghost = null;
      // 指を離した所の目印（少し近くても可）
      let best = null, bd = 1e9;
      document.querySelectorAll('.mk:not(.hide)').forEach((m) => { const r = m.getBoundingClientRect(); const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); if (d < bd) { bd = d; best = m; } });
      if (best && bd < 70) { tapSound(); A.slot(best.dataset.mid.slice(5)); if (!S.plan.holding) car?.setGhost(null); }
    }
    start = null;
  };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}

// 3Dの上に重ねる目印（3Dがないときは、ボタンの一覧）
function makeMarks(list) {
  const out = [];
  const fallback = !car;
  let bar = null;
  if (fallback) { bar = h('<div class="bottom-bar" style="bottom:auto;top:calc(var(--u)*60)"></div>'); ui.appendChild(bar); }
  for (const it of list) {
    let el;
    if (fallback) { el = h(`<button class="btn blue small">${esc(it.label)}</button>`); bar.appendChild(el); }
    else { el = h(`<button class="mk" data-mid="${it.id}"><span class="dot"></span><span class="lbl">${esc(it.label)}</span></button>`); marks.appendChild(el); }
    el.onclick = (e) => { e.stopPropagation(); it.on(); };
    out.push({ ...it, el, show: true, state: '' });
  }
  out.fallback = fallback;
  return out;
}
function updateMarks() {
  const list = view.marksList || view.slotMarks;
  if (!list) return;
  const pts = [];
  for (const m of list) {
    if (list.fallback) { m.el.hidden = !m.show; m.el.classList.toggle('red', m.state === 'bad'); m.el.style.opacity = m.state === 'done' ? 0.5 : 1; continue; }
    const p = car && car.screen(m.id);
    const vis = m.show && p && p.visible;
    m.el.classList.toggle('hide', !vis);
    m.el.classList.toggle('done', m.state === 'done');
    m.el.classList.toggle('bad', m.state === 'bad');
    if (p) pts.push({ m, x: p.x, y: p.y, vis });
  }
  // 近すぎる目印どうしは、画面の上で少し離す（丸と名前の四角どうしが重ならないように。重なりの小さい向きへずらす）
  const vs = pts.filter((q) => q.vis);
  vs.forEach((q) => { q.w = q.m.el.offsetWidth + 6; q.h = q.m.el.offsetHeight + 4; });
  for (let it = 0; it < 10; it++) {
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j]; const dx = b.x - a.x, dy = b.y - a.y;
      const ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (oy <= ox) { const s2 = (dy >= 0 ? 1 : -1) * oy / 2; a.y -= s2; b.y += s2; }
      else { const s2 = (dx >= 0 ? 1 : -1) * ox / 2; a.x -= s2; b.x += s2; }
    }
  }
  // 車の反対側に、まだの目印が残っているとき：左右に動く矢印で「回せる」ことを知らせる
  {
    const open = (S.phase === 'inspect' && S.inspect.open) || (S.phase === 'final' && S.final.open);
    const hidden = (S.phase === 'inspect' || S.phase === 'final') && !list.fallback ? pts.filter((q) => !q.vis && q.m.show && !q.m.state) : [];
    if (!view.around && hidden.length) { view.around = h('<div class="around"><i class="al">◀</i><p class="amsg"></p><i class="ar">▶</i></div>'); ui.appendChild(view.around); }
    if (view.around) {
      const on = hidden.length > 0 && !open;
      view.around.classList.toggle('on', on);
      if (on) view.around.querySelector(".amsg").innerHTML = `<span>↻</span>車の反対側にも <b>あと${hidden.length}か所</b><small>指で左右になぞって、車のまわりを回ろう</small>`;
    }
  }
  const W = window.innerWidth;
  for (const q of pts) {
    const half = Math.min(W / 2 - 4, (q.m.el.querySelector('.lbl')?.offsetWidth || 0) / 2 + 4);
    const x = Math.max(half, Math.min(W - half, q.x)); // 名前が画面からはみ出さないように
    q.m.el.style.left = `${x}px`; q.m.el.style.top = `${q.y}px`;
  }
}
function start3D(mode, opt) {
  if (!car) { ensure3D().then((c) => { if (c && cur.phase === S.phase) { build(); } }); return; }
  c3.classList.add('on');
  car.setMode(mode, opt);
  car.resize(window.innerWidth, window.innerHeight);
}

// ---------- ② 溶接 ----------
function buildWeld() {
  setBg(null, true);
  c2.classList.add('on');
  const ppe = h(`<div class="ppe"><h4>溶接の前に、身を守る道具を3つ選ぼう</h4><div class="row">${S.weld.ppeOrder.map((id) => `<button class="card-part" data-id="${id}"><img src="img/t_${id}.webp" alt=""><b>${esc(PPE[id].name)}</b></button>`).join('')}</div></div>`);
  ppe.querySelectorAll('.card-part').forEach((b) => { b.onclick = () => { const id = b.dataset.id; A.wear(id); if (PPE[id].ok) { audio.play('check'); b.classList.add('worn'); } else { audio.play('miss'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }; });
  const gauge = h('<div class="gauge" hidden><div class="labels"><span>おそい</span><span>ちょうどいい</span><span>はやい</span></div><div class="bar"></div><div class="needle"></div></div>');
  ui.append(ppe, gauge);
  view = { ppe, gauge, needle: gauge.querySelector('.needle') };
  bind2D();
}
function updateWeld() {
  const W = S.weld;
  if (W.sub !== 'ppe' && view.ppe) { view.ppe.remove(); view.ppe = null; }
  view.gauge.hidden = W.sub !== 'bead';
  if (W.sub === 'bead') view.needle.style.left = `${Math.max(0, Math.min(1, W.speed / 2)) * 100}%`;
  $('#stage-guide').textContent = { ppe: '身を守る道具を選ぶ', tack: `光る角をタップして仮付け（${W.tacked.length}/4）`, bead: W.warn === 'off' ? '線の上をなぞろう' : W.warn === 'start' ? '光る丸から なぞり始めよう' : `青く光るお手本の点について、線をなぞる（${W.seam + 1}/2）`, grind: `盛り上がった所だけ平らに（残り${(W.bumps || []).filter((q) => q.h > 0.02).length}か所）。少し傾けて軽く当てる`, done: 'できた！' }[W.sub];
}
// ---------- ③ 木工 ----------
function buildWood() {
  setBg(null, true);
  c2.classList.add('on');
  const readout = h('<div class="readout"><b>0</b><small> mm</small><span class="tgt">1800mm で止めよう</span></div>');
  const hold = h('<div class="holdbtn pass"><span>押して<br>伸ばす</span></div>');
  ui.append(readout, hold);
  view = { readout, hold, num: readout.querySelector('b'), holdTxt: hold.querySelector('span') };
  bind2D();
}
function updateWood() {
  const D = S.wood; const C = CONFIG.wood;
  const guiding = D.sub === 'guide';
  view.readout.hidden = !(D.sub === 'measure' || guiding);
  if (guiding) {
    const mm = Math.abs(D.guide.y - (D.markY - C.guideOff)) * (C.tapeMax / (C.board.y1 - C.board.y0));
    view.num.textContent = mm < 0.5 ? '0' : mm.toFixed(mm < 10 ? 1 : 0);
    const up = D.guide.y > D.markY - C.guideOff;
    view.readout.querySelector('.tgt').textContent = mm < 0.5 ? '刃の線と墨線のずれ。ピッタリ！ 指を離す' : `刃の線と墨線のずれ。定規を${up ? '▲上' : '▼下'}へ`;
  } else {
    view.num.textContent = Math.round(D.tape).toLocaleString();
    view.readout.querySelector('.tgt').textContent = '1800mm で止めよう';
  }
  view.hold.hidden = D.sub !== 'measure';
  view.hold.classList.toggle('on', !!D.holding);
  view.holdTxt.innerHTML = D.holding ? '離して<br>止める' : '押して<br>伸ばす';
  $('#stage-guide').textContent = {
    measure: '画面を押している間メジャーが伸びる。1800mmで離す',
    guide: '定規を動かして、刃が通る線（赤い点線）を墨線に重ねる（ゆっくり動かすと細かく動く）',
    cut: '丸ノコを定規に沿わせて、一定の速さで右へ送る',
    stop: '刃が止まるまで待つ',
    place: '板を、光る場所まで運ぼう',
    screw: `番号の順に固定（${D.screwed.length}/${C.screws.length}）。ボルトは純正の穴に、ビスは継ぎ目の木材に`,
    done: 'できた！',
  }[D.sub];
}
// 溶接・木工の指の操作
function bind2D() {
  c2.onpointerdown = (e) => {
    audio.unlock();
    senEl.classList.add('away'); /* 先輩の吹き出しは、作業を始めたらよける */
    try { c2.setPointerCapture(e.pointerId); } catch {}
    const [x, y] = st2.toBox(e.clientX, e.clientY);
    st2.setFinger([x, y]);
    if (S.phase === 'weld') {
      if (S.weld.sub === 'tack') { const n = S.weld.tacked.length; A.tack(x, y); if (S.weld.tacked.length > n) { audio.zap(); st2.spark(x, y, 18); } }
      else A.touch(x, y, true);
    } else if (S.phase === 'wood') {
      const D = S.wood;
      if (D.sub === 'measure') A.hold(true);
      else if (['guide', 'cut', 'place'].includes(D.sub)) A.touch(x, y, true);
      else if (D.sub === 'screw') startDrive(x, y, e);
    }
  };
  c2.onpointermove = (e) => {
    const [x, y] = st2.toBox(e.clientX, e.clientY);
    st2.setFinger([x, y]);
    if (!(e.buttons & 1) && e.pointerType === 'mouse') return;
    if (S.phase === 'weld' && (S.weld.sub === 'bead' || S.weld.sub === 'grind')) A.touch(x, y, true);
    else if (S.phase === 'wood') {
      if (['guide', 'cut', 'place'].includes(S.wood.sub)) A.touch(x, y, true);
    }
  };
  const up = (e) => {
    const [x, y] = st2.toBox(e.clientX, e.clientY);
    if (S.phase === 'wood' && S.wood.sub === 'screw') stopDrive(e);
    if (S.phase === 'weld') A.touch(x, y, false);
    else if (S.phase === 'wood') { if (S.wood.sub === 'measure') A.hold(false); else if (['guide', 'cut', 'place'].includes(S.wood.sub)) A.touch(x, y, false); }
    if (e.pointerType !== 'mouse') st2.setFinger(null);
  };
  c2.onpointerup = up; c2.onpointercancel = up;
}
// ③ ビス・ボルトを締める：押している間、ドライバーが回ってビスが沈んでいく。奥まで入ると「ギュッ」（ボルトは「カチッ」）
let driveT = null;
function startDrive(x, y, e) {
  const D = S.wood, C = CONFIG.wood;
  const [bu, bv] = boxToBoard(x, y);
  const k = C.screws.findIndex((p, i) => !D.screwed.includes(i) && Math.hypot(p[0] - bu, p[1] - bv) < C.screwR);
  if (k < 0) return;
  const want = D.screwed.length;
  if (k !== want && D.screwMiss < C.screwAssist) { A.screw(bu, bv); return; } // 順番ちがい（先輩が教えてくれる）
  const i = want, bolt = C.screwKind[i] === 'bolt';
  const DUR = (bolt ? 700 : 520) * (A.perk('wood') ? 0.6 : 1); // 得意なら速い
  D._drv = { i, k: 0, bolt, t0: performance.now(), done: 0 };
  audio.play('drill', bolt ? 0.78 : 1.15, DUR / 1000 + 0.05);
  clearInterval(driveT);
  let lastBuzz = 0, lastTick = 0;
  driveT = setInterval(() => {
    const dv = D._drv; if (!dv || dv.done) { clearInterval(driveT); return; }
    const now = performance.now();
    dv.k = Math.min(1, (now - dv.t0) / DUR);
    if (now - lastBuzz > 90) { lastBuzz = now; buzz(bolt ? 14 : 8); }
    if (bolt && now - lastTick > 70) { lastTick = now; audio.sfx('ratchet'); } // インパクトの「ガガガ」
    if (dv.k >= 1) {
      clearInterval(driveT); dv.done = now;
      const p = C.screws[i];
      A.screw(p[0], p[1]);
      const [bx, by] = st2.boardToBox(p[0], p[1]); const b = st2.box;
      const sx = b.x + bx * b.w, sy = b.y + by * b.h;
      if (bolt) { audio.sfx('torque'); audio.sfx('clank'); buzz([30, 20, 40]); popAt(sx, sy - 40, 'カチッ！', 'perfect'); burst(sx, sy, 12, 'spark', 0.9); }
      else { audio.sfx('firm'); buzz(30); popAt(sx, sy - 40, 'ギュッ！', 'good'); burst(sx, sy, 12, 'dust', 0.9); }
    }
  }, 30);
}
function stopDrive() {
  const D = S.wood; const dv = D._drv;
  if (dv && !dv.done) { clearInterval(driveT); D._drv = null; pop('押したまま、奥まで締めよう', 'miss', 50, 40); }
}
function boxToBoard(x, y) { const C = CONFIG.wood; return [(x - (C.slot[0] - C.slotW / 2)) / C.slotW, (y - (C.slot[1] - C.slotH / 2)) / C.slotH]; }

// ---------- ④ 点検 ----------
function buildInspect() {
  setBg('env_neya');
  start3D('lift', { parts: [] });
  view = { marksList: makeMarks(CONFIG.inspect.points.map((id) => ({ id: 'pt_' + id, label: POINTS[id].name.replace(/（.*/, ''), on: () => { tapSound(); A.open(id); } }))) };
  // 点検の6か所の一覧（下）。押すとその場所へカメラが回って、アップが開く
  const chips = h(`<div class="chips">${CONFIG.inspect.points.map((id) => `<button class="chip" data-id="${id}"><i></i><span>${esc(POINTS[id].name.replace(/（.*/, '')).replace('ブレーキ', 'ブレーキ<wbr>').replace('ステアリングの', 'ステアリングの<wbr>').replace('電子', '電子<wbr>').replace('エンジンの', 'エンジンの<wbr>')}</span></button>`).join('')}</div>`);
  chips.querySelectorAll('.chip').forEach((b) => { b.onclick = () => { const id = b.dataset.id; if (S.inspect.checked[id] || S.inspect.open) return; tapSound(); car?.faceAnchor('pt_' + id); setTimeout(() => A.open(id), car ? 550 : 0); }; });
  ui.append(chips, h('<p class="rotate-tip pass tip-up">下の一覧から選ぶか、光る場所をタップ（指でなぞると車の周りを回れる）</p>'));
  view.chips = chips;
  updateInspect();
}
function updateInspect() {
  const I = S.inspect;
  view.marksList.forEach((m) => { const id = m.id.slice(3); m.state = I.checked[id] === 'bad' ? 'bad' : I.checked[id] ? 'done' : ''; });
  const n = Object.keys(I.checked).length;
  view.chips?.querySelectorAll('.chip').forEach((b) => { const c = I.checked[b.dataset.id]; b.className = 'chip' + (c === 'bad' ? ' bad' : c ? ' done' : ''); b.querySelector('i').textContent = c === 'bad' ? '!' : c ? '✓' : ''; });
  $('#stage-guide').textContent = `光る場所をタップして点検（${n}/6）・見つけた異常 ${I.found}`;
  // アップの窓
  if (I.open && (!view.win || view.win.id !== I.open)) {
    view.win?.el.remove();
    const id = I.open, P = POINTS[id];
    const idx = CONFIG.inspect.points.indexOf(id);
    const bad = S.bad.includes(id);
    const sheet = bad ? 'check_bad' : 'check_ok';
    const col = idx % 3, row = Math.floor(idx / 3);
    // 確かめ方ごとに、本物に近い指の動き：照らす（なぞる）／測る（長押し）／手で回す（左右にこする）／診断機（プラグを運ぶ）
    const howTip = esc(P.tip || { look: '指でなぞって、ライトで照らそう', measure: 'ゲージを当てて、針が止まるまで長押し', spin: '左右にこすって、手で回してみよう', diag: 'プラグを、車の差しこみ口まで運ぼう' }[P.how]);
    const el = h(`<div class="closeup"><div class="panel win">
      <h3>${esc(P.name)}<small>${esc(P.act || HOW[P.how])}</small></h3>
      <div class="pic how-${P.how}" style="background-image:url(img/${sheet}.webp);background-size:300% 200%;background-position:${col * 50}% ${row * 100}%">
        <div class="dark"></div>
        <div class="gesture"><p class="tip">${howTip}</p>${P.how === 'diag' ? '<div class="port"></div><div class="plug"></div>' : ''}${P.how === 'spin' ? '<div class="spinner">↻</div>' : ''}${P.how === 'measure' ? '<div class="needle-ring"><i></i></div>' : ''}</div>
        <div class="gbar"><i></i></div>
        <div class="sample" style="background-image:url(img/check_ok.webp);background-size:300% 200%;background-position:${col * 50}% ${row * 100}%"><i class="spot" style="left:${SPOT[id][0] * 100}%;top:${SPOT[id][1] * 100}%;width:${SPOT[id][2] * 200}%"></i><span>正常の見本</span></div>
        <i class="spot big" style="left:${SPOT[id][0] * 100}%;top:${SPOT[id][1] * 100}%;width:${SPOT[id][2] * 200}%"></i>
      </div>
      <p class="reading"></p>
      <div class="judge" hidden><button class="btn blue" data-v="0">ヨシ！<br>異常なし</button><button class="btn red" data-v="1">異常あり<br>報告する</button></div>
    </div></div>`);
    ui.appendChild(el);
    bindGesture(el.querySelector('.pic'), P.how);
    el.querySelectorAll('.judge .btn').forEach((b) => { b.onclick = () => { const v = b.dataset.v === '1'; const truth = S.bad.includes(id); A.judge(v); if (truth && !v) { audio.play('miss'); el.querySelector('.pic').animate([{ outline: '6px solid #e63946' }, { outline: '0 solid transparent' }], { duration: 900, iterations: 2 }); } }; });
    view.win = { id, el };
  }
  if (view.win) {
    const id = view.win.id;
    if (!I.open) { view.win.el.remove(); view.win = null; }
    else if (I.examined[id]) {
      const el = view.win.el;
      if (!el.querySelector('.pic').classList.contains('lit')) {
        el.querySelector('.pic').classList.add('lit');
        const bad = S.bad.includes(id);
        const r = el.querySelector('.reading'); r.textContent = bad ? POINTS[id].bad : POINTS[id].ok; r.classList.toggle('bad', false);
        el.querySelector('.judge').hidden = false;
      }
    }
  }
}

// ④ 点検で「見る所」（正常と異常の写真がちがう所。art-src/out の2枚の差から求めた）：x, y, 半径（写真の幅を1として）
const SPOT = { tire: [0.43, 0.62, 0.24], brake: [0.63, 0.5, 0.2], oil: [0.55, 0.66, 0.24], boot: [0.53, 0.38, 0.22], muffler: [0.47, 0.56, 0.22], diag: [0.58, 0.62, 0.2] };
// ④ 確かめる指の動き。下のバーがいっぱいになったら「確かめた」
function bindGesture(pic, how) {
  const bar = pic.querySelector('.gbar i');
  let prog = 0, done = false, down = false, last = null, near = false, holdT = null;
  const set = (v) => {
    if (done) return;
    prog = Math.max(0, Math.min(1, v));
    bar.style.width = `${prog * 100}%`;
    if (how === 'measure') pic.style.setProperty('--ang', `${-60 + prog * 150}deg`);
    if (prog >= 1) { done = true; clearInterval(holdT); audio.play('check'); A.examine(); }
  };
  const pos = (e) => { const r = pic.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
  const plug = pic.querySelector('.plug'), port = pic.querySelector('.port');
  pic.addEventListener('pointerdown', (e) => {
    if (done) return;
    down = true; last = pos(e);
    try { pic.setPointerCapture(e.pointerId); } catch {}
    if (how === 'look') { pic.style.setProperty('--lx', `${last.x}px`); pic.style.setProperty('--ly', `${last.y}px`); }
    if (how === 'measure') { audio.play('tap'); let t0 = performance.now(); holdT = setInterval(() => { const t = performance.now(); set(prog + (t - t0) / (A.perk('inspect') ? 520 : 900)); t0 = t; }, 30); } /* 実際の時間で数える（重い端末でも0.9秒で測れる） */
  });
  pic.addEventListener('pointermove', (e) => {
    if (!down || done) return;
    const p = pos(e); const dx = p.x - last.x, dy = p.y - last.y; last = p;
    if (how === 'look') {
      pic.style.setProperty('--lx', `${p.x}px`); pic.style.setProperty('--ly', `${p.y}px`);
      { const sp = SPOT[S.inspect?.open] || [0.5, 0.5, 0.25]; if (Math.hypot(p.x / p.w - sp[0], p.y / p.h - sp[1]) < Math.max(0.22, sp[2] * 1.3)) near = true; } // 大事な所（光る丸の所）を照らした
      set(Math.min(near ? 1 : 0.85, prog + Math.hypot(dx, dy) / (p.w * (A.perk('inspect') ? 0.9 : 1.6))));
    } else if (how === 'spin') {
      pic.style.setProperty('--spin', `${(parseFloat(pic.style.getPropertyValue('--spin')) || 0) + dx * 1.5}deg`);
      set(prog + Math.abs(dx) / (p.w * 1.8));
    } else if (how === 'diag' && plug) {
      plug.style.left = `${p.x}px`; plug.style.top = `${p.y}px`;
      const pr = port.getBoundingClientRect(), r = pic.getBoundingClientRect();
      if (Math.hypot(p.x - (pr.left - r.left + pr.width / 2), p.y - (pr.top - r.top + pr.height / 2)) < pr.width * 0.8) { set(1); audio.play('lever'); }
    }
  });
  const up = () => { down = false; clearInterval(holdT); if (how === 'diag' && plug && !done) { plug.style.left = ''; plug.style.top = ''; } };
  pic.addEventListener('pointerup', up); pic.addEventListener('pointercancel', up);
}

// ---------- ⑤ 完成検査・納車 ----------
function buildFinal() {
  setBg('env_factory');
  start3D('final', { parts: ['beacon', 'floor', 'shelf', 'hook'], defect: S.defect });
  const list = h(`<div class="panel order"><h3>完成検査 <small>依頼書と比べる</small></h3><ul>${CONFIG.final.checks.map((id) => `<li data-id="${id}"><i></i><span>${esc(PARTS[id].name)}</span></li>`).join('')}</ul></div>`);
  ui.append(list, h('<p class="rotate-tip pass">指でなぞると、車が回るよ</p>'));
  view = { list, marksList: makeMarks(CONFIG.final.checks.map((id) => ({ id: 'chk_' + id, label: PARTS[id].name.replace(/（.*/, ''), on: () => { tapSound(); audio.sfx('whoosh'); A.check(id); } }))) };
  updateFinal();
}
function updateFinal() {
  const F = S.final;
  view.list.querySelectorAll('li').forEach((li) => { const ok = F.checked.includes(li.dataset.id); li.classList.toggle('ok', ok); li.querySelector('i').textContent = ok ? '✓' : ''; });
  view.marksList.forEach((m) => { const id = m.id.slice(4); m.state = F.checked.includes(id) ? 'done' : ''; m.show = F.sub === 'check' && !F.open; });
  $('#stage-guide').textContent = F.sub === 'check' ? (F.open ? `${TEST[F.open].act}（${F.checked.length}/4）` : `光る場所をタップして、動かして確かめる（${F.checked.length}/4）`) : F.sub === 'deliver' ? '検査済のハンコを押して、納車しよう' : '納車！';
  // 確かめるシート（車は見えたまま）
  if (F.open && (!view.sheet || view.sheet.id !== F.open)) {
    view.sheet?.el.remove();
    const id = F.open, T = TEST[id];
    const el = h(`<div class="sheet panel insp"><p class="req"><b>依頼書</b>${esc(REQ[id])}</p><p class="look"><span class="act">${esc(T.act)}</span>${esc(T.tip)}</p><div class="tpad"></div><p class="tres"></p><div class="okrow" hidden><button class="btn okbtn yoshi"><i>指差し確認</i>ヨシ！</button></div></div>`);
    ui.appendChild(el); view.sheet = { id, el, mode: 'test' };
    buildTest(el.querySelector('.tpad'), id);
    el.querySelector('.okbtn').onclick = (e) => { if (el.dataset.yoshi) return; el.dataset.yoshi = '1'; audio.play('stamp'); audio.sfx('clank'); buzz([20, 30, 40]); burst(e.clientX, e.clientY, 18, 'star', 1.3); popAt(e.clientX, e.clientY - 50, 'ヨシ！', 'perfect'); stampMark(el); setTimeout(() => A.verdict(), 480 / TS); };
  }
  if (car && car.state.focus !== (F.open || null)) car.focus(F.open || null); /* 確かめる部品にカメラを寄せる */
  view.list.style.visibility = F.open ? 'hidden' : '';
  document.querySelector('.rotate-tip')?.classList.toggle('hide-tip', !!F.open);
  if (view.sheet) {
    if (!F.open) { view.sheet.el.remove(); view.sheet = null; }
    else if (F.fixing && view.sheet.mode === 'test' && view.sheet.el.querySelector('.tres').dataset.shown) {
      // 直す：確かめた結果を見せてから、直し方の操作に切りかえる
      view.sheet.mode = 'fix';
      const el = view.sheet.el;
      setTimeout(() => {
        if (!view.sheet || view.sheet.el !== el) return;
        el.querySelector('.look').innerHTML = `<span class="act fix">直す</span>${esc(TEST[F.open].fix)}`;
        const pad = el.querySelector('.tpad'); pad.innerHTML = ''; pad.className = 'tpad';
        buildFix(pad, F.open);
      }, 1100 / TS);
    } else if (F.retest && !F.tested && view.sheet.mode === 'fix') {
      // 直った → 3Dで直る様子を見せてから、もう一度確かめる
      view.sheet.mode = 'retest';
      const el = view.sheet.el, id = F.open;
      setTimeout(() => {
        if (!view.sheet || view.sheet.el !== el) return;
        el.querySelector('.look').innerHTML = `<span class="act re">確かめ直す</span>直した所を、もう一度${esc(TEST[id].act.replace('て確かめる', 'て確かめよう'))}`;
        const r = el.querySelector('.tres'); r.textContent = ''; r.className = 'tres'; delete r.dataset.shown;
        const pad = el.querySelector('.tpad'); pad.innerHTML = '';
        buildTest(pad, id, true);
      }, 1500 / TS);
    }
  }
  if (F.sub === 'deliver' && !view.delBtn) {
    car?.beacon(true); /* 納車は回転灯を光らせて出発 */
    view.delBtn = h('<div class="bottom-bar act"><button class="btn pulse">検査済のハンコを押して、納車！</button></div>');
    view.delBtn.querySelector('button').onclick = () => {
      view.delBtn.querySelector('button').disabled = true;
      const st = h('<div class="bigstamp"><span>検査済</span></div>'); ui.appendChild(st);
      audio.sfx('whoosh'); setTimeout(() => { audio.play('stamp'); audio.sfx('impact'); buzz([30, 30, 60]); shakeFrame(true); burst(...centerOf(st), 22, 'star', 1.6); }, 260 / TS);
      setTimeout(() => {
        st.remove();
        audio.play('car_door'); A.deliver(); view.delBtn.remove();
        car?.startDrive(); setTimeout(() => audio.play('car_engine', 1, 1.6), 450 / TS); setTimeout(() => audio.play('car_pass', 1, 2.2), 1500 / TS);
        const lb = h('<div class="letterbox"><i></i><i></i><b>DELIVERED</b></div>'); fx.appendChild(lb); setTimeout(() => lb.remove(), 3400 / TS);
        setTimeout(() => showReveal(), (car ? 2600 : 600) / TS);
      }, 1100 / TS);
    };
    ui.appendChild(view.delBtn);
  }
}
// 確かめたあとの赤い「ヨシ」のハンコ
function stampMark(el) { const m = h('<i class="okstamp">ヨシ</i>'); el.appendChild(m); }
// 結果の文字（よい手ごたえ＝緑、異常＝赤）
function showResult(pad, ok, text) {
  const el = pad.closest('.sheet'); const r = el.querySelector('.tres');
  r.textContent = text; r.className = 'tres ' + (ok ? 'ok' : 'bad'); r.dataset.shown = '1';
  if (ok) { el.querySelector('.okrow').hidden = false; audio.play('kira'); }
  else { audio.play('miss'); shakeFrame(true); buzz([40, 40, 40]); }
}
// 数字を少しずつ動かして見せる（デジタル表示）
const fmt1 = (v) => v.toFixed(1);
// ---------- 確かめる操作（retest：直したあとの確かめ直し） ----------
function buildTest(pad, id, retest = false) {
  const T = TEST[id];
  const bad = () => id === S.defect && !S.final.fixed;
  const done = (ok) => { A.test(); showResult(pad, ok, ok ? (retest ? '直った！ ' : '') + T.ok : T.bad); updateFinal(); };
  pad.className = 'tpad steel';
  if (id === 'beacon') {
    // 運転席の操作盤：① 安全カバーを上げる → ② スイッチを入れる → 作動ランプと回転灯を見る
    pad.classList.add('t-switch');
    pad.innerHTML = `<div class="dash"><div class="plate">回転灯<small>DC 12V</small></div><div class="sw${retest ? ' open' : ''}"><div class="lever"></div><div class="cover"><span>カバー</span></div></div><div class="led"><i></i><small>作動</small></div></div><p class="hint">${retest ? 'スイッチを入れ直して、もう一度確かめよう' : '① 安全カバーを上げる → ② スイッチを入れる'}</p>`;
    const sw = pad.querySelector('.sw'), led = pad.querySelector('.led'), hint = pad.querySelector('.hint');
    sw.onclick = (e) => {
      if (!sw.classList.contains('open')) { sw.classList.add('open'); audio.sfx('click'); buzz(10); hint.textContent = '② スイッチを入れる'; return; }
      if (sw.classList.contains('on')) return;
      sw.classList.add('on'); audio.sfx('click'); audio.sfx('clank'); buzz(18); ripple(e.clientX, e.clientY, 'big');
      setTimeout(() => {
        if (!bad()) { led.classList.add('on'); car?.beacon(true); audio.sfx('rise'); car?.nudge(0.6); burst(...centerOf(led), 18, 'star', 1.3); done(true); }
        else { led.classList.add('dead'); audio.sfx('creak'); popAt(...centerOf(led), 'ランプが点かない…', 'bad'); done(false); }
      }, 450 / TS);
    };
  } else if (id === 'floor') {
    // 床に体重をかける：長押しで体重の数字が上がり、たわみ（へこみ）が出ないか見る
    pad.classList.add('t-hold');
    pad.innerHTML = '<div class="foot"><div class="boot"></div><b>長押しで体重をかける</b></div><div class="dig"><span>体重</span><b class="kg">0</b><small>kg</small><span>たわみ</span><b class="mm">0.0</b><small>mm</small></div>';
    const ft = pad.querySelector('.foot'), kg = pad.querySelector('.kg'), mm = pad.querySelector('.mm');
    let t0 = 0, timer = null, k = 0;
    const stop = () => { clearInterval(timer); timer = null; if (k < 1) { k = 0; kg.textContent = '0'; mm.textContent = '0.0'; car?.press(0); ft.classList.remove('down'); } };
    ft.onpointerdown = (e) => {
      if (k >= 1 || timer) return; e.preventDefault(); try { ft.setPointerCapture(e.pointerId); } catch {}
      ft.classList.add('down'); audio.sfx('creak'); buzz(10); t0 = performance.now();
      timer = setInterval(() => {
        k = Math.min(1, (performance.now() - t0) / 900);
        kg.textContent = String(Math.round(k * 65)); mm.textContent = fmt1(k * 0.2); car?.press(k);
        if (k >= 1) {
          clearInterval(timer); timer = null;
          audio.sfx('thud'); buzz(45); car?.nudge(1); shakeFrame(); burst(...centerOf(ft), 16, 'dust', 1.2); popAt(...centerOf(ft), 'ドスン！', 'good');
          setTimeout(() => { car?.press(0); ft.classList.remove('down'); done(true); }, 350 / TS);
        }
      }, 30);
    };
    ft.onpointerup = stop; ft.onpointercancel = stop;
  } else if (id === 'shelf') {
    // 棚を揺する：取っ手を左右にこする。揺れ幅（mm）が基準 1mm 以下ならしっかり
    pad.classList.add('t-shake');
    pad.innerHTML = '<div class="track"><span>◀</span><div class="grip"><i></i>揺する</div><span>▶</span></div><div class="dig"><span>揺れ幅</span><b class="mm">0.0</b><small>mm</small><span class="std">基準 1mm以下</span></div><div class="meter"><i></i></div>';
    const tr = pad.querySelector('.track'), gp = pad.querySelector('.grip'), mt = pad.querySelector('.meter i'), mmEl = pad.querySelector('.mm');
    let lastX = null, dir = 0, turns = 0, fin = false, maxMM = 0; const need = retest || A.perk('final') ? 3 : 5;
    tr.onpointerdown = (e) => { if (fin) return; try { tr.setPointerCapture(e.pointerId); } catch {} lastX = e.clientX; };
    tr.onpointermove = (e) => {
      if (lastX == null || fin) return;
      const r = tr.getBoundingClientRect();
      gp.style.left = `${Math.max(14, Math.min(86, (e.clientX - r.left) / r.width * 100))}%`;
      const dx = e.clientX - lastX; if (Math.abs(dx) < 6) return;
      const d = Math.sign(dx); lastX = e.clientX;
      if (d !== dir) {
        if (dir !== 0) {
          turns++; mt.style.width = `${Math.min(100, turns / need * 100)}%`;
          car?.shake(0.45);
          const [cx, cy] = centerOf(gp);
          const a = bad() ? 9 + Math.random() * 5 : 0.2 + Math.random() * 0.4; maxMM = Math.max(maxMM, a); mmEl.textContent = fmt1(maxMM);
          mmEl.parentElement.classList.toggle('ng', maxMM > 1);
          if (bad()) { audio.sfx('rattle'); buzz([18, 15, 18]); popAt(cx, cy - 30, 'ガタッ！', 'bad'); shakeFrame(); }
          else { audio.sfx('firm'); buzz(12); popAt(cx, cy - 30, 'ゴン', 'good'); }
          if (turns >= need) { fin = true; setTimeout(() => done(!bad()), 450 / TS); }
        }
        dir = d;
      }
    };
    const up = () => { lastX = null; gp.style.left = '50%'; };
    tr.onpointerup = up; tr.onpointercancel = up;
  } else if (id === 'hook') {
    // フックを引っぱる：取っ手を上へ。引っぱる力（kgf）が 50 まで上がれば合格。ゆるいとその前に「グラッ」
    pad.classList.add('t-pull');
    const total = retest ? 1 : 4;
    pad.innerHTML = '<div class="dots">' + [0, 1, 2, 3].map((i) => `<i data-i="${i}"${i >= total ? ' class="skip"' : ''}>${i + 1}</i>`).join('') + '</div><div class="rail"><div class="handle"><i></i>引っぱる ▲</div></div><div class="dig vert"><span>引っぱる力</span><b class="kgf">0</b><small>kgf</small><span class="std">確かめる力 50kgf</span></div>';
    const rail = pad.querySelector('.rail'), hd = pad.querySelector('.handle'), dots = pad.querySelectorAll('.dots i'), kgf = pad.querySelector('.kgf');
    let i = 0, y0 = null, k = 0, fin = false, loose = false;
    const mark = () => { dots.forEach((d, j) => d.classList.toggle('cur', j === i)); car?.pullHook(i, 0); kgf.textContent = '0'; kgf.parentElement.classList.remove('ng', 'okv'); };
    mark();
    hd.onpointerdown = (e) => { if (fin) return; e.preventDefault(); try { hd.setPointerCapture(e.pointerId); } catch {} y0 = e.clientY; hd.classList.add('drag'); audio.sfx('tick'); };
    hd.onpointermove = (e) => {
      if (y0 == null || fin) return;
      const H = rail.getBoundingClientRect().height * 0.62;
      k = Math.max(0, Math.min(1, (y0 - e.clientY) / H));
      hd.style.transform = `translateY(${-k * H}px)`;
      const looseNow = bad() && i === 0;
      kgf.textContent = String(Math.round(k * 50));
      car?.pullHook(i, looseNow ? Math.min(1, k * 2.2) : k);
      if ((looseNow && k >= 0.4) || k >= 1) {
        y0 = null; loose = looseNow;
        const [cx, cy] = centerOf(hd);
        if (loose) { car?.pullHook(i, 1); audio.sfx('rattle'); audio.sfx('creak', 0.05); buzz([30, 20, 30]); popAt(cx, cy - 20, `${kgf.textContent}kgfでグラッ！`, 'bad'); kgf.parentElement.classList.add('ng'); shakeFrame(); car?.nudge(0.8); dots[i].classList.add('bad'); }
        else { kgf.textContent = '50'; kgf.parentElement.classList.add('okv'); audio.sfx('firm'); buzz(15); popAt(cx, cy - 20, 'ガッチリ', 'good'); dots[i].classList.add('ok'); }
        k = 1;
        setTimeout(release, 420 / TS);
      }
    };
    const release = () => {
      hd.classList.remove('drag'); hd.style.transform = ''; y0 = null;
      if (k >= 1) {
        car?.pullHook(i, loose ? 0.25 : 0); k = 0;
        i++;
        if (i >= total) { fin = true; car?.pullHook(-1, 0); const anyBad = bad(); setTimeout(() => done(!anyBad), 250 / TS); return; }
        mark();
      } else { car?.pullHook(i, 0); k = 0; kgf.textContent = '0'; }
    };
    hd.onpointerup = () => { if (y0 != null) release(); };
    hd.onpointercancel = hd.onpointerup;
  }
}
// 直し終わった：3Dで直る様子を見せる（確かめ直しは updateFinal が用意する）
function fixedFx(el, text) {
  const [cx, cy] = centerOf(el);
  car?.repair(); car?.nudge(0.6);
  popAt(cx, cy - 40, text, 'perfect'); burst(cx, cy, 20, 'star', 1.4);
  audio.sfx('firm'); setTimeout(() => audio.play('perfect'), 150 / TS);
}
// ---------- 直す操作 ----------
function buildFix(pad, id) {
  pad.className = 'tpad steel';
  if (id === 'beacon') {
    // コネクタ：① 奥まで差しこむ → ② ロックをカチッと押す
    pad.classList.add('t-plug');
    pad.innerHTML = '<div class="cable"><div class="plugx"><span>コネクタ</span><i class="latch">ロック</i></div><div class="sock">差しこみ口</div></div><p class="hint">① 奥まで差しこむ → ② ロックをカチッと押す</p>';
    const pl = pad.querySelector('.plugx'), so = pad.querySelector('.sock'), cb = pad.querySelector('.cable'), lt = pad.querySelector('.latch'), hint = pad.querySelector('.hint');
    let sx = null, inserted = false, locked = false;
    pl.onpointerdown = (e) => { if (inserted) return; e.preventDefault(); try { pl.setPointerCapture(e.pointerId); } catch {} sx = e.clientX; audio.sfx('tick'); };
    pl.onpointermove = (e) => {
      if (sx == null || inserted) return;
      const max = so.getBoundingClientRect().left - pl.getBoundingClientRect().width - cb.getBoundingClientRect().left - 4 + so.getBoundingClientRect().width * 0.35;
      const dx = Math.max(0, Math.min(max, e.clientX - sx));
      pl.style.transform = `translateX(${dx}px)`;
      if (dx >= max - 2) { inserted = true; sx = null; pl.classList.add('in'); audio.sfx('plug'); buzz(20); hint.textContent = '② ロックをカチッと押す'; lt.classList.add('ready'); }
    };
    pl.onpointerup = () => { if (!inserted) { sx = null; pl.style.transform = ''; } };
    pl.onpointercancel = pl.onpointerup;
    lt.onclick = (e) => {
      e.stopPropagation(); if (!inserted || locked) return; locked = true;
      lt.classList.add('locked'); audio.sfx('click'); audio.sfx('plug', 0.05); buzz(35);
      A.fix('good'); fixedFx(so, 'カチッ！');
    };
    return;
  }
  // トルクレンチ：円をなぞって締める。規定トルク 40N·m で「カチッ」と鳴ったら止める（回しすぎると締めすぎ）
  if (id === 'hook') car?.pullHook(0, 0.25); // ゆるんでいたフック（1番）にカメラを戻す
  pad.classList.add('t-wrench');
  pad.innerHTML = '<div class="dial"><div class="gauge"></div><div class="bolt"></div><div class="arm"><i></i></div></div><div class="dig vert"><span>トルク</span><b class="nm">0.0</b><small>N·m</small><span class="std">規定 40N·m</span></div><p class="hint">円にそって右回り（時計回り）になぞる</p>';
  const dial = pad.querySelector('.dial'), arm = pad.querySelector('.arm'), gauge = pad.querySelector('.gauge'), nm = pad.querySelector('.nm');
  const NEED = 540, OVER = A.perk('final') ? 150 : 70, TQ = 40; // 1回転半で規定トルク。そのあと OVER° 以上回すと締めすぎ
  let deg = 0, lastA = null, tickAcc = 0, clicked = false, rot = 0, fin = false;
  const angle = (e) => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
  const draw = () => { const k = Math.min(1.25, deg / NEED); gauge.style.setProperty('--k', k); nm.textContent = fmt1(k * TQ); dial.classList.toggle('hot', deg > NEED); nm.parentElement.classList.toggle('okv', clicked && deg <= NEED + OVER); nm.parentElement.classList.toggle('ng', deg > NEED + OVER * 0.6); arm.style.transform = `rotate(${rot}deg)`; };
  const finishWrench = () => { fin = true; fixedFx(dial, 'ピタッ！'); };
  dial.onpointerdown = (e) => { if (fin) return; e.preventDefault(); try { dial.setPointerCapture(e.pointerId); } catch {} lastA = angle(e); };
  dial.onpointermove = (e) => {
    if (lastA == null || fin) return;
    const a = angle(e); let d = a - lastA; if (d > 180) d -= 360; if (d < -180) d += 360; lastA = a;
    if (d <= 0) return; // 右回りだけ
    deg += d; rot += d; tickAcc += d;
    if (tickAcc >= 24) { tickAcc = 0; audio.sfx('ratchet'); buzz(4); }
    if (!clicked && deg >= NEED) {
      clicked = true; audio.sfx('torque'); buzz(50); car?.nudge(0.7);
      const [cx, cy] = centerOf(dial); popAt(cx, cy - 40, 'カチッ！ 40N·m', 'perfect'); burst(cx, cy, 14, 'star');
      dial.classList.add('click');
    }
    if (deg >= NEED + OVER) {
      lastA = null; const [cx, cy] = centerOf(dial);
      popAt(cx, cy - 40, '締めすぎ！', 'bad'); audio.sfx('creak'); shakeFrame(true); buzz([60, 40, 60]);
      A.fix('over');
      if (S.final.fixing) { deg = NEED * 0.55; clicked = false; dial.classList.remove('click'); } // ゆるめて、もう一度
      else finishWrench();
    }
    draw();
  };
  dial.onpointerup = () => {
    lastA = null;
    if (!fin && clicked && deg < NEED + OVER && S.final.fixing) { A.fix('good'); finishWrench(); }
  };
  dial.onpointercancel = dial.onpointerup;
  draw();
}
function showReveal() {
  if (S.phase !== 'final') return;
  c3.classList.remove('on'); marks.innerHTML = ''; ui.innerHTML = '';
  $('#hud').hidden = true; senEl.hidden = true;
  setBg('bg_evening');
  audio.ambient(false); audio.bgm('bgm_end');
  const el = h(`<section class="reveal"><p>販売店さんに、引き渡し完了！<br>キミも手伝った1台が、<br>お客さまのもとへ。</p><button class="btn">次へ</button></section>`);
  el.querySelector('button').onclick = () => { tapSound(); A.proceed(); };
  ui.appendChild(el);
  audio.play('clear');
}

// 場面クリア
function showClear(kind, stars, msg) {
  if (kind === 'final') return; // 納車は showReveal
  setTimeout(() => {
    if (S.phase !== kind) return;
    const st0 = S.stats[kind] || {};
    const el = h(`<div class="clear"><div class="panel win"><div class="tag">STAGE ${CUTIN[kind]?.[0] || ''} CLEAR</div><h2>${esc(STAGE_NAME[kind].replace(/^.\s*/, ''))}</h2>${starHtml(stars)}<p>${esc(msg)}</p><div class="clear-pts"><span>この作業の点 <b>${(st0.pts || 0).toLocaleString()}</b></span><span>段取りボーナス <b>+${(st0.timeBonus || 0).toLocaleString()}</b>（${Math.round(st0.time || 0)}秒）</span></div><button class="btn">次へ</button></div></div>`);
    el.querySelector('button').onclick = () => { tapSound(); A.proceed(); };
    ui.appendChild(el);
    audio.play(stars === 3 ? 'perfect' : 'clear'); if (stars === 3) confetti(24);
    el.querySelectorAll('.stars i').forEach((st, i) => setTimeout(() => { if (!st.classList.contains('on')) return; audio.sfx('clank'); buzz(18); burst(...centerOf(st), 10, 'star', 1.1); }, (250 + i * 180) / TS)); /* ★が1つずつ、ガン！ */
    if (stars === 3) setTimeout(() => audio.sfx('hero'), 900 / TS);
  }, 700 / TS);
}

// ---------- 結果 ----------
function buildResult() {
  setBg(null, true);
  frame.style.background = '';
  const R = S.result;
  const rows = ['plan', 'weld', 'wood', 'inspect', 'final'].map((k) => `<div class="res-row"><span>${esc(STAGE_NAME[k])}</span>${starHtml(S.stats[k]?.stars || 0)}</div>`).join('');
  const fit = FITS[R.fit];
  // 自己ベスト（この端末だけに保存。保存できなくても遊べる）
  let best = 0, newBest = false;
  try { best = Number(localStorage.getItem('tecs_best')) || 0; if (R.pts > best) { newBest = best > 0; best = R.pts; localStorage.setItem('tecs_best', String(best)); } } catch { best = Math.max(best, R.pts); }
  const letter = { 職人級: 'S', 一人前: 'A', 頼れる新人: 'B', のびしろ大: 'C' }[R.rank] || 'B';
  const msgs = senpaiMessages();
  const el = h(`<section class="scroll result">
    <h2><small>RESULT</small>今日の仕事の振り返り</h2>
    <div class="res-grid">
      <div class="res-left">
        <div class="medal rank-${letter}"><div class="medal-ring"><b>${letter}</b><span>RANK</span></div><div class="medal-title">${esc(R.rank)}</div></div>
        <div class="res-score"><small>得点</small><b>${R.pts.toLocaleString()}</b>${newBest ? '<span class="newbest">自己ベスト更新！</span>' : ''}</div>
        ${perkInfo() ? `<p class="perkres"><i>得意スキル</i>「${esc(perkInfo().skill)}」（${esc(perkInfo().label)}）で <b>+${(R.perkPts || 0).toLocaleString()}点</b></p>` : ''}
        <div class="res-sub"><span>★ ${R.stars} / ${R.maxStars}</span><span>最大コンボ ${R.maxCombo}</span><span>自己ベスト ${best.toLocaleString()}</span></div>
        <div class="res-rows">${rows}</div>
      </div>
      <div class="res-right">
        <div class="bars"><div>正確さ<span><i style="width:${Math.round(R.acc * 100)}%"></i></span></div><div>安全<span><i style="width:${Math.round(R.safe * 100)}%"></i></span></div><div>丁寧さ<span><i style="width:${Math.round(R.care * 100)}%"></i></span></div></div>
        <div class="msgs">${msgs.map((m) => `<div class="msg ${m.who}"><img src="img/${m.who}_${m.face}.webp" alt=""><div><small>${esc(m.name)}</small><p>${esc(m.text)}</p></div></div>`).join('')}</div>
        <div class="fit"><img src="img/${FIT_IMG[R.fit]}.webp" alt=""><div><small>あなたに向いている職場は…</small><b>${esc(fit.name)}</b><p>${esc(fit.text)}</p><p class="fit-note">※ゲームの遊び方から出した結果です。実際の適性を判断するものではありません。</p></div></div>
      </div>
    </div>
    <div class="center"><button class="btn" id="go">会社カードを見る（${S.cards.length}枚）</button></div>
  </section>`);
  ui.appendChild(el);
  el.querySelector('#go').onclick = () => { tapSound(); A.proceed(); };
  confetti(40); audio.play('kira'); setTimeout(() => audio.play('clap'), 400);
  setTimeout(() => { audio.sfx('impact'); buzz([30, 30, 60]); shakeFrame(true); const md = document.querySelector('.medal'); if (md) { burst(...centerOf(md), 26, 'star', 1.7); burst(...centerOf(md), 14, 'spark', 1.3); } }, 380 / TS); /* ランクのメダルがドン！ */ /* ファンファーレはやめて、キラッ＋拍手だけ */
}
// 結果の画面の、先輩2人のひとこと（よかった所＋次のアドバイス）
function senpaiMessages() {
  const st = (k) => S.stats[k]?.stars || 0;
  const weld = st('weld'), wood = st('wood'), insp = st('inspect'), fin = st('final'), plan = st('plan');
  const mk = [];
  const good = weld >= wood ? 'weld' : 'wood', weak = good === 'weld' ? 'wood' : 'weld';
  const praise = {
    weld: weld >= 3 ? '溶接のビード、むらがなくてきれいだった。手が落ち着いてる証拠だ。' : '溶接はしっかりつながってた。',
    wood: wood >= 3 ? '採寸もまっすぐな切り口も見事。木工の筋がいいな。' : '床板はしっかり収まってた。',
  }[good];
  const advice = {
    weld: weld >= 3 ? '' : '溶接は、青いお手本の点と同じ速さを体で覚えると、ぐっときれいになる。',
    wood: wood >= 3 ? '' : '木工は「測る・切る」の正確さが勝負。1800mmぴったりを目指そう。',
  }[weak];
  mk.push({ who: 'makabe', face: weld + wood >= 5 ? 'smile' : 'explain', name: '真壁 先輩（本社工場）', text: `${praise}${advice || 'この調子なら、すぐ現場で任せられるよ。'}${plan >= 3 ? ' 依頼書の読み取りも完璧だった。' : ''}` });
  const it = insp >= 3 ? '点検では異常をしっかり見つけてくれたね。その目は整備に向いてるよ。' : insp >= 2 ? '点検はよくできてた。迷ったら「正常の見本」と見比べるクセをつけよう。' : '点検は、見本と見比べるのがコツ。最初はみんな見落とすから大丈夫。';
  const fn = fin >= 3 ? '完成検査も完璧。お客さまに安心して渡せる仕事だった。' : '完成検査は、依頼書と一つずつ見比べれば大丈夫。';
  mk.push({ who: 'hinata', face: insp + fin >= 5 ? 'smile' : 'explain', name: '日向 先輩（寝屋川工場）', text: `${it}${fn}` });
  return mk;
}
function cardHint(id) { // 手に入れていないカードの、手に入る場所のヒント
  if (id === 'kengaku' || id === 'tsukin') return `もう一方の入り方（${S.route === 'career' ? '高校を卒業して入社' : '転職して入社'}）で遊ぶと手に入る`;
  if (id === 'camper') return 'かくしカード。依頼書の装備えらびに、ひみつがあるかも';
  return '職場体験の1日の中で、先輩の話を聞くと手に入る';
}
function buildCards() {
  setBg(null, true);
  const el = h(`<section class="scroll">
    <h2><small>COMPANY CARDS</small><span class="nw">トヨタテックス大阪って、</span><span class="nw">こんな会社</span></h2>
    <p class="cardcount">GET <b>${CARD_ORDER.filter((id) => S.cards.includes(id)).length}</b> / ${CARD_ORDER.length}</p>
    <div class="cards">${CARD_ORDER.map((id) => {
      const c = CARDS[id];
      if (S.cards.includes(id)) return `<div class="ccard"><span class="got">GET</span><img src="img/${CARD_IMG[id]}.webp" alt="" loading="lazy"><b>${esc(c.title)}</b><p>${esc(c.text)}</p></div>`;
      return `<div class="ccard lock"><div class="q"><img src="img/${CARD_IMG[id]}.webp" alt="" loading="lazy"><i>?</i></div><b>？？？</b><p>${esc(cardHint(id))}</p></div>`;
    }).join('')}</div>
    <div class="center"><button class="btn" id="go">募集のご案内へ</button></div>
  </section>`);
  ui.appendChild(el);
  el.querySelector('#go').onclick = () => { tapSound(); A.proceed(); };
}
function buildRecruit() {
  setBg(null, true);
  const hs = S.route !== 'career';
  const table = hs
    ? `<tr><th>募集</th><td>新卒採用（高校・専門・短大・大学の3月卒業見込みの方）</td></tr>
       <tr><th>職場</th><td>本社工場（架装）・寝屋川工場（整備）・西中島センター（点検）</td></tr>
       <tr><th>給与</th><td>基本給 189,700円〜（高卒）／賞与 年3回（7・12・3月）／昇給 年1回</td></tr>
       <tr><th>時間</th><td>9:00〜17:20（休憩75分）</td></tr>
       <tr><th>休日</th><td>日曜・祝日・夏季休暇など（年間休日116日・会社カレンダーによる）</td></tr>
       <tr><th>選考</th><td>筆記試験（一般常識）→ 面接。会社説明会・工場見学会あり</td></tr>`
    : `<tr><th>募集</th><td>キャリア採用（高校卒業以上・普通自動車免許）。資格がない方もOK</td></tr>
       <tr><th>職種</th><td>車両の加工・カスタマイズ（溶接・木工）／自動車整備士／整備の受付・手配 など</td></tr>
       <tr><th>給与</th><td>月給 20万〜30万円（経験・能力による）／賞与 年3回</td></tr>
       <tr><th>時間</th><td>9:00〜17:20（休憩75分）</td></tr>
       <tr><th>休日</th><td>日曜・祝日・夏季休暇など（年間休日116日・会社カレンダーによる）／転勤なし</td></tr>
       <tr><th>待遇</th><td>資格取得支援・資格手当・住宅手当・食事手当・退職金・確定拠出年金 など</td></tr>`;
  const el = h(`<section class="scroll recruit">
    <h2><small>RECRUIT</small>募集のご案内</h2>
    <p class="lead">${hs ? 'まずは工場見学で、<br>本物の溶接や整備を見てみよう。' : '未経験からはじめた先輩が多数。<br>まずは工場見学から。'}</p>
    <div class="rec-grid"><div>
    <table>${table}</table>
    <p class="src">※ ${esc(SITE.INFO_DATE)}時点の公式サイト・求人情報をもとにしています。最新の条件は採用ページでご確認ください。</p>
    </div><div>
    <div class="steps">${hs ? '<div><b>STEP 1</b>　進路の先生に「トヨタテックス大阪が気になる」と相談</div><div><b>STEP 2</b>　会社説明会・工場見学会に参加</div><div><b>STEP 3</b>　応募（学校を通して）</div>' : '<div><b>STEP 1</b>　採用ページからエントリー</div><div><b>STEP 2</b>　工場見学会で職場を見る</div><div><b>STEP 3</b>　面接</div>'}</div>
    <div class="links">
      <a class="btn" href="${hs ? SITE.RECRUIT_NEW : SITE.RECRUIT_CAREER}" target="_blank" rel="noopener">${hs ? '新卒採用ページを見る' : '中途採用ページを見る（エントリー）'}</a>
      <a class="btn ghost" href="${hs ? SITE.RECRUIT_CAREER : SITE.RECRUIT_NEW}" target="_blank" rel="noopener">${hs ? '中途採用ページはこちら' : '新卒採用ページはこちら'}</a>
      <a class="btn ghost" href="${SITE.COMPANY}" target="_blank" rel="noopener">トヨタテックス大阪 公式サイト</a>
      <button class="btn blue" id="again">もう一度遊ぶ</button>
    </div>
    </div></div>
    <p class="credit">株式会社トヨタテックス大阪（大阪府寝屋川市）<br>ゲームに出てくる人物・依頼主・1日の流れは架空のものです。</p>
  </section>`);
  ui.appendChild(el);
  el.querySelector('#again').onclick = () => { tapSound(); restart(); };
}
function restart() {
  game = createGame({ config: CONFIG, random: seededRandom(Math.floor(Math.random() * 1e9)) });
  S = game.state; A = game.actions;
  frame.style.background = '';
  build();
}

// ---------- できごと（音・効果）----------
function handleEvents() {
  for (const e of game.takeEvents()) {
    switch (e.type) {
      case 'senpai': showSenpai(S.senpai); break;
      case 'card': { const c = CARDS[e.id]; const t = $('#toast'); t.innerHTML = `<i>CARD</i>${esc(c.title)}`; t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; audio.play('good'); audio.sfx('rise'); buzz(12); clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 2500 / TS); break; }
      case 'miss': audio.play('miss'); updateCombo(false); buzz([25, 30, 25]); shakeFrame(); break;
      case 'place': { audio.play('lever'); audio.play('kira'); audio.sfx('clank'); buzz(30); shakeFrame(); pop('ピタッ！', 'perfect', 50, 50); car?.place(e.id); car?.setGhost(null); car?.nudge?.(0.6); const sp = car?.screen('slot_' + e.slot); if (sp && sp.visible) { burst(sp.x, sp.y, 18, 'star', 1.3); burst(sp.x, sp.y, 10, 'spark'); } break; }
      case 'pick': audio.play('check'); audio.sfx('pop'); buzz(8); car?.setGhost(e.id); break;
      case 'wear': audio.sfx('pop'); buzz(15); pop('装着！', 'good', 50, 55); break;
      case 'arc': audio.loop('arc', e.on); break;
      case 'grinder': audio.loop('grinder', e.on); break;
      case 'saw': audio.loop('saw', e.on); break;
      case 'tape': audio.loop('tape', true); break;
      case 'seamDone': pop(e.q > 0.85 ? 'きれい！' : e.q > 0.65 ? 'OK！' : 'つながった', e.q > 0.85 ? 'perfect' : 'good', 50, 40); audio.play(e.q > 0.85 ? 'perfect' : 'good'); buzz(e.q > 0.85 ? [20, 30, 40] : 20); if (e.q > 0.85) { burst(...at(50, 42), 20, 'star', 1.4); shakeFrame(); audio.sfx('shakin'); } break;
      case 'measured': audio.loop('tape', false); audio.sfx('click'); pop(e.grade === 'perfect' ? `${e.mm}mm ピッタリ！` : `${e.mm}mm`, e.grade === 'perfect' ? 'perfect' : 'good', 50, 40); audio.play(e.grade === 'perfect' ? 'perfect' : 'good'); buzz(e.grade === 'perfect' ? [20, 30, 40] : 15); if (e.grade === 'perfect') { burst(...at(50, 40), 18, 'star', 1.3); audio.sfx('shakin'); } break;
      case 'cut': audio.play(e.q >= 0.85 ? 'perfect' : 'good'); buzz(30); shakeFrame(); burst(...at(78, 30), 16, 'dust', 1.3); pop(e.q >= 0.85 ? 'まっすぐ！' : e.q >= 0.65 ? 'OK！' : '切れた', e.q >= 0.85 ? 'perfect' : 'good', 50, 40); break;
      case 'guided': audio.play('lever'); audio.sfx('click'); buzz(e.grade === 'perfect' ? [15, 30, 15] : 15); if (e.grade === 'perfect') burst(...at(50, 40), 14, 'star'); pop(e.grade === 'perfect' ? '定規ピッタリ！' : `ずれ ${e.mm.toFixed(0)}mm`, e.grade === 'perfect' ? 'perfect' : 'good', 50, 40); break;
      case 'bumpFlat': audio.play('check'); audio.sfx('pop'); buzz(15); break;
      case 'placed': audio.play('perfect'); audio.sfx('thud'); buzz([30, 20, 50]); shakeFrame(true); burst(...at(50, 62), 22, 'dust', 1.6); burst(...at(50, 62), 14, 'star', 1.3); pop('ピタッ！', 'perfect', 50, 50); break;
      case 'screw': break;
      case 'examine': break;
      case 'found': audio.play('perfect'); audio.sfx('shakin'); buzz([30, 40, 30]); shakeFrame(true); burst(...at(50, 40), 22, 'star', 1.5); pop('異常を発見！', 'perfect', 50, 40); break;
      case 'ok': audio.play('good'); buzz(12); break;
      case 'checked': audio.play('good'); buzz(15); pop('OK！', 'good', 50, 45); break;
      case 'fix': buzz([20, 30, 50]); shakeFrame(); break;
      case 'recheck': audio.voice('v_found'); audio.sfx('hero'); burst(...at(50, 40), 24, 'star', 1.6); break;
      case 'stageClear': showClear(e.kind, e.stars, e.msg); buzz([20, 40, 60]); break;
      case 'skillLive': showSkillLive(); break;
      case 'pts': showPts(e); break;
      case 'comboBreak': pop(`${e.combo}コンボ 終了`, 'miss', 50, 34); break;
      case 'phase': break;
      default: break;
    }
  }
}

// 点数が入ったとき：大きく「+120」と出し、上の数字をはねさせる。大きい点は画面を少しゆらす
let lastPtT = 0;
function showPts(e) {
  if (e.quiet) { const sc = $('#score'); sc.textContent = S.score.pts.toLocaleString(); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump'); updateCombo(true); return; } // 小さな点（大きな文字は出さない）
  const el = h(`<div class="ptpop${e.n < 100 ? ' small' : ''}"><b>+${e.n}</b><span>${esc(e.label)}${e.mult > 1.001 ? `　×${e.mult.toFixed(2)}` : ''}</span></div>`);
  const now = performance.now();
  if (now - lastPtT < 400) el.style.top = '36%'; // 続けて出るときは少しずらす
  lastPtT = now;
  fx.appendChild(el); setTimeout(() => el.remove(), 1000);
  const sc = $('#score'); sc.textContent = S.score.pts.toLocaleString(); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump');
  updateCombo(true);
  if (e.n >= 250) { frame.classList.remove('shake'); void frame.offsetWidth; frame.classList.add('shake'); }
  if (e.combo > 0 && e.combo % 5 === 0) audio.play('kira');
}
function updateCombo(popIt) {
  const c = $('#combo'); const n = S.score.combo;
  c.hidden = n < 2;
  c.classList.toggle('hot', n >= 5); c.classList.toggle('fire', n >= 10);
  if (n >= 2) { c.innerHTML = `<b>${n}</b>コンボ`; if (popIt) { c.classList.remove('cpop'); void c.offsetWidth; c.classList.add('cpop'); if (n === 5 || n === 10 || n === 20 || n === 30) { audio.sfx('rise'); buzz([15, 20, 30]); const [x, y] = centerOf(c); burst(x, y, 16, 'spark', 1.3); popAt(x - 60, y + 50, `${n} COMBO!`, 'perfect'); } } }
}

// ---------- テスト用の入口 ----------
window.__game = {
  get state() { return S; }, get actions() { return A; }, get game() { return game; }, flow: FLOW, config: CONFIG,
  get has3d() { return !!car; }, get d3() { return car && car.debug(); }, get car() { return car; },
  get phase() { return cur.phase; }, box: () => st2.box, seed: SEED, cutin: (p) => showCutin(p),
};
const jumpTo = params.get('scene');
if (jumpTo != null) {
  if (params.get('route')) S.route = params.get('route');
  game.jump(Number(jumpTo));
  ensure3D(); preload2d();
}

// ---------- 音のボタン ----------
const muteBtn = $('#mute');
muteBtn.onclick = (e) => { e.stopPropagation(); audio.unlock(); audio.setMuted(!audio.muted); muteBtn.classList.toggle('off', audio.muted); };

// ---------- 毎フレーム ----------
let last = performance.now();
function loop(now) { step(now); requestAnimationFrame(loop); }
// 画面が描きかえられない間（裏のタブなど）も、ゲームの進行と画面の部品の入れかえは止めない
setInterval(() => { const n = performance.now(); if (n - last > 250) step(n, 0.5); }, 120);
function step(now, cap = 0.2) { // 遅い端末でも、ゲームの進みがゆっくりになりすぎないように
  const dt = Math.min(cap, (now - last) / 1000) * TS;
  last = now;
  game.tick(dt);
  if (S.phase !== cur.phase || S.step !== cur.step) build();
  handleEvents();
  if (S.phase === 'talk') updateTalk(dt);
  else if (S.phase === 'plan') updatePlan();
  else if (S.phase === 'weld') updateWeld();
  else if (S.phase === 'wood') updateWood();
  else if (S.phase === 'inspect') updateInspect();
  else if (S.phase === 'final') updateFinal();
  if (!senEl.hidden && performance.now() > senUntil) senEl.hidden = true;
  if (c3.classList.contains('on') && car) { car.render(dt); updateMarks(); }
  if (c2.classList.contains('on')) st2.draw(S.phase, S, dt);
}
build();
requestAnimationFrame(loop);
