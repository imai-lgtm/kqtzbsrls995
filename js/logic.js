// TECS FACTORY（トヨタテックス大阪 仕事体感ゲーム）：ゲームのルール
// 画面を描く処理は main.js / stage2d.js / car3d.js。ここは DOM を使わないので、Node でも動く（tools/check.mjs が自動プレイで何百回も回す）。
// 時間は advance(dt) で一定の刻み（1/60秒）ずつ進める。座標は「作業の箱」の中を 0〜1 で表す（左上が 0,0）。

export const CONFIG = {
  step: 1 / 60,
  // 点数：できごとごとの点。つづけて成功するとコンボ（1回ごとに +5%、最大 +50%）。間違えるとコンボは0に戻る
  points: { place: 100, stamp: 50, wear: 30, tack: 60, seam: 400, measured: { perfect: 300, good: 200, ok: 100 }, cut: [300, 200, 100], placed: 100, screw: 40, found: 200, ok: 100, checked: 100, fix: 150, deliver: 300 },
  comboStep: 0.05, comboMax: 10,
  // 段取りボーナス：この秒数より早く終えると、早いほど多く（最大300点）。速さだけで評価しないよう、上限は小さめ
  par: { plan: 18, weld: 28, wood: 26, inspect: 28, final: 22 }, parBonus: 1500,
  perkMult: 1.3, // 得意スキルの作業の点の倍率
  perfectBonus: 600, // ★3でクリアしたときのボーナス（上手さが点に出るように）
  lock: 0.5, // 場面が切りかわってから、この秒数は操作を受けつけない

  // ① 依頼書を読んで装備を置く
  plan: {
    needs: ['beacon', 'floor', 'shelf', 'hook'],
    decoys: ['bed', 'fare', 'stretcher', 'awning'],
    decoyCount: 2,
  },
  // ② 溶接
  weld: {
    ppeNeed: ['mask', 'leather', 'apron'],
    ppeDecoy: ['gunte', 'sunglass'],
    tacks: [[0.2, 0.345], [0.797, 0.345], [0.2, 0.664], [0.797, 0.664]], // 仮付けの点（棚の骨組みの角）
    tackR: 0.09, // 仮付けの点を押したと数える近さ
    // 本溶接の線（作業の箱の中の 始点→終点）。骨組みの上の横の継ぎ目と、右の縦の継ぎ目
    seams: [
      { a: [0.225, 0.355], b: [0.775, 0.355] },
      { a: [0.781, 0.375], b: [0.781, 0.645] },
    ],
    reach: 0.075, // 線からこの距離までなら、トーチが線にのる
    grab: 0.11, // いまの溶接の先端からこの距離までに指を置くと、つづきから溶接できる
    ideal: 0.32, // ちょうどよい速さ（線の長さを1として、1秒に進む割合）
    goodLo: 0.5, goodHi: 1.8, // ちょうどよい速さの はば（ideal の何倍か）
    cells: 24, // 溶接のあとを このマスに分けて出来を記録する
    maxStep: 0.06, // 1刻みで進める最大（指が飛んでも一気に進まない）
    // グラインダー：棚板の上の面（物が当たる面）だけ、余盛り（盛り上がったビード）を平らにする。
    //   盛り上がりの上で動かすと削れる。平らになったあとも削り続けると「えぐれ」（削りすぎ）
    bumps: [0.1, 0.3, 0.5, 0.7, 0.9], // 余盛りの位置（上の継ぎ目の線の上、0〜1。1つが幅0.2を受け持つ）
    bumpR: 0.1, // この近さを動かすと削れる（線の方向）
    grindRate: 3.5, // 指が動いた距離あたりの削れる量
    overLimit: 1.2, // 平らになった所に、この秒数とどまって削り続けると「えぐれ」
    assistAfter: 18, // 1本の線にこの秒数かかったら、先輩が手をそえる（どこを押しても線にそって進む）
    tackAssist: 8, // 仮付けにこの秒数かかったら、どこを押しても次の角が付く
  },
  // ③ 木工
  wood: {
    target: 1800, // 床板の長さ（mm）
    tapeSpeed: 520, // メジャーが伸びる速さ（mm/秒）
    tapeMax: 2300,
    measureGrades: [[8, 'perfect'], [25, 'good'], [60, 'ok']], // ずれ（mm）がこれ以下なら
    // 板の位置（wood_board の絵の上の、作業の箱の中の位置）
    board: { x0: 0.124, x1: 0.867, y0: 0.077, y1: 0.944 },
    // 丸ノコ：まず「丸ノコ定規」を墨線から（ベースの端から刃までの距離ぶん）離して当てる → 定規に沿わせて一定の速さで送る → 刃が止まるまで待つ
    guideOff: 0.04, // 定規を置く線は、墨線からこれだけ上（作業の箱の高さを1として）
    guideStart: 0.6, // 定規を置いてある所
    guideGrades: [[2, 'perfect'], [5, 'good'], [10, 'ok']], // 定規のずれ（mm）がこれ以下なら
    sawIdeal: 0.28, sawGoodLo: 0.55, sawGoodHi: 1.6, // ちょうどいい送りの速さ（板の幅を1として1秒に）と、そのはば（倍）
    sawCells: 20, sawStop: 0.9, // 刃が止まるまで待つ秒数
    placeTol: 0.07, // 床板をはめ込む位置の ゆるさ
    slot: [0.515, 0.68], slotW: 0.45, slotH: 0.37, // 床板をはめる場所（荷室の後ろ半分）
    boardStart: [0.5, 0.3], // 板を置いてある場所
    // 固定する所（板の上を0〜1で）と順番。車用の床キットと同じく、車体の鉄板には新しく穴をあけない：
    //   ① 純正のフックのボルト穴4か所に、ボルトで共締め（対角の順に：左上→右下→右上→左下）
    //   ② 前の床板との継ぎ目の木材に、ビスを4本（左から）
    screws: [[0.09, 0.14], [0.91, 0.86], [0.91, 0.14], [0.09, 0.86], [0.2, 0.035], [0.4, 0.035], [0.6, 0.035], [0.8, 0.035]],
    screwKind: ['bolt', 'bolt', 'bolt', 'bolt', 'screw', 'screw', 'screw', 'screw'],
    screwR: 0.07,
    guideAssist: 3, // 定規をこの回数合わせそこねたら、先輩が合わせてくれる
    placeAssist: 2, // 板をこの回数はめそこねたら、どこで離しても はまる
    screwAssist: 3, // ビスの順番をこの回数間違えたら、押したビスが次の番号になる
  },
  // ④ 点検（寝屋川工場）
  inspect: {
    points: ['tire', 'brake', 'oil', 'boot', 'muffler', 'diag'],
    badCount: 2,
  },
  // ⑤ 完成検査・納車
  final: {
    checks: ['beacon', 'floor', 'shelf', 'hook'],
    defects: ['beacon', 'shelf', 'hook'], // このうち1つに直す所がある
  },
};

// 部品の説明（①で使う）。need：お客さまの困りごと（依頼書の書き方）、slot：取り付ける場所
export const PARTS = {
  beacon: { name: '回転灯', slot: 'roof', need: '夜の道路工事でも、遠くから目立つようにしたい' },
  floor: { name: '鉄板の床（しま鋼板）', slot: 'floor', need: '重い工具をのせても、床がへこまないようにしたい' },
  shelf: { name: 'スチール棚', slot: 'wall', need: '工具やコーンを、整理して積みたい' },
  hook: { name: 'ロープフック', slot: 'corner', need: '走っている間に、荷物が動かないようにしたい' },
  bed: { name: 'ベッドキット', slot: 'floor', for: 'キャンピングカー' },
  fare: { name: '料金箱', slot: 'wall', for: '路線バス' },
  stretcher: { name: 'ストレッチャーの固定台', slot: 'floor', for: '患者輸送車' },
  awning: { name: 'サイドオーニング（日よけ）', slot: 'roof', for: 'キャンピングカーや商品展示車' },
};
// 完成検査で比べる依頼書の文
export const REQ = {
  beacon: '回転灯：スイッチを入れると光ること',
  floor: '鉄板の床：荷室の床に すき間なく張ること',
  shelf: 'スチール棚：左の壁に まっすぐ取り付けること',
  hook: 'ロープフック：床の四すみに 4か所、しっかり固定すること',
};
// 完成検査で、どこを見ればよいか（答えは言わない）
export const LOOK = { beacon: '光っているかな？', floor: 'すき間なく張ってあるかな？', shelf: 'まっすぐ付いているかな？', hook: '光る丸の所に、フックの輪が付いているかな？' };
// 完成検査：手を動かして確かめる（本物の完成検査と同じく、動かして・揺すって・引っぱって確かめる）
//   ok / bad：確かめたときの手ごたえ。fix：直し方
export const TEST = {
  beacon: { act: 'スイッチを入れて確かめる', tip: 'スイッチを押して、回転灯が光って回るか見よう', ok: '光って、くるくる回っている！', bad: 'スイッチを入れても、光らない…', fix: 'ゆるんだ配線のコネクタを、カチッと奥まで差しこもう' },
  floor: { act: '踏んで確かめる', tip: '床を長押しして、体重をかけてみよう', ok: '浮きも、すき間も、ガタつきもない！', bad: '', fix: '' },
  shelf: { act: '揺すって確かめる', tip: '左右に大きくこすって、棚を手で揺すってみよう', ok: 'ビクともしない！', bad: 'ガタガタ動く！ ボルトがゆるんでいる', fix: 'レンチを回して締める。カチッと鳴ったら止める（締めすぎない）' },
  hook: { act: '引っぱって確かめる', tip: '上へ引っぱって、4つのフックを1つずつ確かめよう', ok: '4つとも、しっかり固定されている！', bad: '1つ、グラッと浮いた！ ボルトがゆるんでいる', fix: 'レンチを回して締める。カチッと鳴ったら止める（締めすぎない）' },
};
export const SLOTS = { roof: '屋根の上', floor: '荷室の床', wall: '荷室の壁', corner: '荷室の床の四すみ' };

export const PPE = {
  mask: { name: '遮光面', ok: true },
  leather: { name: '革手袋', ok: true },
  apron: { name: '前かけ（革）', ok: true },
  gunte: { name: '軍手', ok: false, why: '軍手は火花で燃えやすい。溶接は革手袋だよ' },
  sunglass: { name: 'サングラス', ok: false, why: '溶接の光はとても強い。サングラスでは目を守れない。遮光面だよ' },
};

// 点検する場所。how：確かめ方（目で見る・測る・手で回す・診断機）
// act：見出しの横に出す「確かめ方」、tip：指の動かし方（実際の点検の手順に合わせる）
export const POINTS = {
  tire: { name: 'タイヤ', how: 'measure', act: 'ゲージで測る', tip: 'デプスゲージを溝に当てて、長押し（くぎ・傷・片減りも見る）',
    ok: '溝 5.8mm・くぎや傷 なし（使用限度 1.6mm）', bad: '溝 1.4mm。使用限度の 1.6mm を下回っている' },
  brake: { name: 'ブレーキパッド', how: 'look', act: '点検窓から見る', tip: '指でなぞって、キャリパーの点検窓をライトで照らそう（パッドの残りを見る）',
    ok: 'パッドの残り 9mm（新品 約11mm）', bad: 'パッドの残り 2mm。交換をすすめる（使用限度 1mm）' },
  oil: { name: 'エンジンの下（オイル漏れ）', how: 'look', ok: 'にじみ・しずく なし', bad: 'オイルがにじんで、しずくが落ちている' },
  boot: { name: 'ステアリングのブーツ', how: 'look', tip: '指でなぞって、じゃばらの谷までライトで照らそう', ok: 'じゃばらのゴムに 破れ・ひび なし', bad: 'じゃばらのゴムが切れて、中のグリスが見える' },
  muffler: { name: 'マフラー', how: 'look', ok: 'さび・穴 なし', bad: 'さびて穴があいている（排気もれ）' },
  diag: { name: '電子診断機', how: 'diag', act: '運転席の足元につなぐ', tip: '診断機のプラグを、運転席の足元の差しこみ口まで運ぼう',
    ok: '故障コード なし', bad: '故障コード P0135（O2センサーのヒーター回路）。コードを記録して原因を点検' },
};
export const HOW = { look: '目で見る', measure: '測る', spin: '回して見る', diag: '診断機をつなぐ' };

// 入り方を選んだあとに選ぶ「自分のこと」。stage：経験が生きる作業、on：その作業のどのできごとで、who：声をかける先輩
export const BACKGROUNDS = {
  career: {
    q: '前の仕事は？',
    opts: {
      service: { skill: 'お客さま目線', desc: '⑤完成検査：確かめる動作が少なくてすみ、締めすぎにも強い', label: '接客・販売', stage: 'final', on: 'checked', who: 'makabe', text: '確かめ方がていねいだね。お客さまの目線で見られるのは、接客の経験が生きてる。' },
      office: { skill: '書類に強い', desc: '①依頼書：部品を持つと、付ける場所が金色に光る', label: '事務', stage: 'plan', on: 'stamp', who: 'makabe', text: '依頼書を読むのが早い。書類に強いのは、事務の経験が生きてるね。' },
      factory: { skill: '段取り力', desc: '②溶接：「ちょうどいい速さ」の幅が広い', label: '工場・製造', stage: 'weld', on: 'seamDone', who: 'makabe', text: '段取りがいい。ものづくりの現場の経験が生きてるね。' },
      driver: { skill: '車に慣れている', desc: '④点検：照らす・測る・つなぐがすばやい', label: '運転・配送', stage: 'inspect', on: 'examine', who: 'hinata', text: '車の扱いに慣れてるね。運転の仕事の経験、ここで生きるよ。' },
      other: { skill: '手際のよさ', desc: '③木工：採寸と定規がピタッと合いやすく、締めるのも速い', label: 'その他', stage: 'wood', on: 'placed', who: 'makabe', text: '手際がいいね。どんな仕事の経験も、現場のどこかで生きる。' },
    },
  },
  hs: {
    q: '高校で好きだった授業は？',
    opts: {
      make: { skill: '実習の手つき', desc: '②溶接：「ちょうどいい速さ」の幅が広い', label: 'ものづくり・実習', stage: 'weld', on: 'seamDone', who: 'makabe', text: 'いい手つきだ。実習でものをつくった経験が生きてるね。' },
      math: { skill: '数字に強い', desc: '③木工：採寸と定規がピタッと合いやすく、締めるのも速い', label: '数学', stage: 'wood', on: 'measured', who: 'makabe', text: '数字に強いと、採寸はお手のもの。数学、ちゃんと役に立つでしょ？' },
      sports: { skill: '体力と集中力', desc: '⑤完成検査：確かめる動作が少なくてすみ、締めすぎにも強い', label: '体育・部活', stage: 'final', on: 'checked', who: 'makabe', text: '部活で鍛えた体力と集中力は、現場の宝だよ。' },
      art: { skill: '図面を読む力', desc: '①依頼書：部品を持つと、付ける場所が金色に光る', label: '美術・技術', stage: 'plan', on: 'stamp', who: 'makabe', text: '図面を読むのがうまい。美術や技術の授業が生きてるね。' },
      other: { skill: '観察力', desc: '④点検：照らす・測る・つなぐがすばやい', label: 'その他', stage: 'inspect', on: 'examine', who: 'hinata', text: 'よく見てるね。どんな授業も、どこかで生きるよ。' },
    },
  },
};

// 場面の順番
export const FLOW = [
  { kind: 'title' },
  { kind: 'select' },
  { kind: 'talk', id: 'intro' },
  { kind: 'talk', id: 'morning' },
  { kind: 'plan', clock: '9:10' },
  { kind: 'talk', id: 'weldIntro' },
  { kind: 'weld', clock: '10:00' },
  { kind: 'talk', id: 'woodIntro' },
  { kind: 'wood', clock: '11:00' },
  { kind: 'talk', id: 'lunch' },
  { kind: 'talk', id: 'neya' },
  { kind: 'inspect', clock: '13:30' },
  { kind: 'talk', id: 'break' },
  { kind: 'final', clock: '15:30' },
  { kind: 'talk', id: 'end' },
  { kind: 'result' },
  { kind: 'cards' },
  { kind: 'recruit' },
];

// 会話。who：makabe（本社工場の先輩）・hinata（寝屋川工場の先輩）・me（自分）・narr（ナレーション）・sales（営業）・dealer（販売店）
// route：hs（高卒）・career（転職）だけに出る行。call：大きなボタンで声を出す行。card：この行で手に入る会社カード。bg：背景
// choice：選んで聞く（lunch）。clock：時計の表示
export const TALKS = {
  intro: [
    { bg: 'ceremony', who: 'narr', voice: 'v_intro0', text: '春。キミは、トヨタテックス大阪に入社した。', clock: '4月' },
    { bg: 'ceremony', who: 'narr', route: 'hs', voice: 'v_intro_hs', text: '高校を卒業したばかり。車は好きだけど、溶接も整備も、まだやったことがない。' },
    { bg: 'ceremony', who: 'narr', route: 'career', voice: 'v_intro_cr', text: '前の仕事は、車とは関係なかった。資格もない。それでも「手を動かす仕事がしたい」と思って転職した。' },
    { bg: 'ceremony', who: 'narr', route: 'hs', text: '好きだった授業は「{bg}」。それが仕事のどこかで役に立つなんて、まだ思ってもいない。' },
    { bg: 'ceremony', who: 'narr', route: 'career', text: '前の仕事は「{bg}」。その経験が、思わぬところで生きることになる。' },
    { bg: 'ceremony', who: 'makabe', face: 'smile', voice: 'v_hello', text: '本社工場の真壁です。最初はみんな未経験。研修で、一つずつ覚えていけば大丈夫。', card: 'mikeiken' },
    { bg: 'training', who: 'narr', voice: 'v_training', text: '入社してからの研修で、ビジネスの基礎、溶接の講習、グループの施設での整備の勉強……。', card: 'kenshu', clock: '4〜6月' },
    { bg: 'training', who: 'narr', voice: 'v_start', text: '──そして3か月後。今日は、1台の車が仕上がるまでを、いろいろな部門をまわって体験する日。', clock: '7月' },
    { bg: 'training', who: 'makabe', face: 'smile', text: '今日の案内役は、ぼく。注文を受けて、作って、点検して、引き渡すまで。会社の仕事をひと通り体験してもらうよ。' },
  ],
  morning: [
    { bg: 'morning', who: 'makabe', face: 'normal', voice: 'v_morning', text: 'おはよう。朝礼の最後は、いつものあれでいこう。', clock: '9:00' },
    { bg: 'morning', who: 'me', voice: 'v_call', call: '今日も 無事故・無違反！', text: '（みんなで声をそろえる）', card: 'anzen' },
    { bg: 'office', who: 'makabe', face: 'explain', voice: 'v_kasou', text: 'うちは、ふつうの車に棚や床や回転灯を取り付けて、仕事用の特別な車に仕上げる会社。これを「架装」っていうんだ。', card: 'kasou' },
    { bg: 'office', who: 'makabe', face: 'explain', text: '一般のお客さまに直接は売らない。トヨタの販売店から、こういう依頼書が届く。', card: 'dealer' },
    { bg: 'office', who: 'makabe', face: 'explain', text: '最初は事務所の仕事。依頼書を読んで装備を決め、見積もりを出して、CADで図面にする。工場が作り始めるのは、そのあとなんだ。' },
    { bg: 'office', who: 'makabe', face: 'smile', text: '今日の1台は、道路の工事会社さんのハイエース。依頼書の「困りごと」を読んで、必要な装備を決めよう。' },
  ],
  weldIntro: [
    { bg: 'factory', who: 'makabe', face: 'normal', text: '図面ができたら、ここからは本社工場の出番。工場は溶接部門と木工部門に分かれていて、ぼくは溶接部門。', clock: '10:00', card: 'bumon' },
    { bg: 'factory', who: 'makabe', face: 'explain', text: 'まずは溶接部門で、荷室に付けるスチール棚の骨組みを作る。' },
    { bg: 'factory', who: 'makabe', face: 'stop', voice: 'v_weld', text: '溶接は、火花と強い光が出る。まずは身を守る道具から。' },
  ],
  woodIntro: [
    { bg: 'factory', who: 'makabe', face: 'smile', text: 'いい骨組みだ。次は、となりの木工部門へ。床や棚の板を、ミリ単位で仕上げるプロたちだ。', clock: '11:00' },
    { bg: 'factory', who: 'makabe', face: 'explain', text: '荷室の前半分の床は、朝のうちに木工部門が張ってくれた。後ろ半分を、体験させてもらおう。溶接と木工、それぞれのプロがチームで1台を仕上げるんだ。' },
  ],
  lunch: [
    { bg: 'lunch', who: 'makabe', face: 'smile', text: 'おつかれ。お昼にしよう。気になること、なんでも聞いていいよ。', clock: '12:00' },
    {
      bg: 'lunch', who: 'me', choice: [
        { id: 'pay', label: 'お給料や ボーナスのこと' },
        { id: 'rest', label: 'お休みのこと' },
        { id: 'trip', label: '会社の行事のこと' },
      ],
    },
  ],
  lunchAnswers: {
    pay: [
      { bg: 'lunch', who: 'makabe', face: 'explain', text: 'ボーナスは年に3回。7月と12月と3月。食事手当や、資格を取ると付く資格手当もあるよ。', card: 'bonus' },
    ],
    rest: [
      { bg: 'lunch', who: 'makabe', face: 'explain', text: '日曜と祝日は休み。夏休みもある。転勤もないから、地元で長く働けるよ。', card: 'yasumi' },
    ],
    trip: [
      { bg: 'lunch', who: 'makabe', face: 'smile', text: '懇親会や忘年会、それに社員旅行。行き先はハワイや沖縄になったこともあるんだ。', card: 'ryokou' },
    ],
  },
  neya: [
    { bg: 'neya', who: 'makabe', face: 'normal', text: '午後は工場を移動して、寝屋川工場へ。本社工場とは別の場所にある、車検や点検をする工場だ。', clock: '13:00' },
    { bg: 'neya', who: 'hinata', face: 'smile', voice: 'v_neya', text: '寝屋川工場の日向です。ここには、月に2,500台以上の車がやってくるの。', card: 'neya' },
    { bg: 'neya', who: 'hinata', face: 'explain', text: 'ここでは、フロントが販売店からの予約や作業の手配をして、わたしたち整備士が点検・整備をする。みんなで分担してるの。' },
    { bg: 'neya', who: 'hinata', face: 'explain', text: 'ライトで照らして見て、ゲージで測って、診断機も使う。1台ずつ、丁寧にね。一緒に点検しよう。' },
  ],
  break: [
    { bg: 'break', who: 'hinata', face: 'smile', text: 'おつかれさま！ 休憩しよう。', clock: '15:00' },
    { bg: 'break', who: 'hinata', face: 'explain', route: 'career', text: 'わたしも転職組。前は事務の仕事で、資格もなかったんだ。うちは途中から入った人が半分以上いるよ。', card: 'chuto' },
    { bg: 'break', who: 'hinata', face: 'explain', route: 'hs', text: 'わたしは転職して入ったんだ。高校から入った人も、途中から入った人も、一緒に働いてるよ。', card: 'chuto' },
    { bg: 'break', who: 'hinata', face: 'smile', voice: 'v_shikaku', text: '整備士の資格は、グループの研修で勉強して取れる。費用の支援もあるから、わたしも働きながら取ったよ。', card: 'shikaku' },
    { bg: 'break', who: 'hinata', face: 'normal', text: '女性整備士の採用にも取り組んでいて、産休・育休もある。長く働ける会社だと思う。', card: 'nagaku' },
    { bg: 'break', who: 'makabe', face: 'normal', text: 'さあ、本社工場にもどろう。朝の車が、完成してるはずだ。' },
    { bg: 'break', who: 'makabe', face: 'explain', text: '最後は、完成した車が依頼書どおりかを確かめて、販売店に引き渡す。ふだんは営業の仕事。今日は営業の目で見てみよう。' },
  ],
  end: [
    { bg: 'evening', who: 'makabe', face: 'smile', voice: 'v_end', text: '今日の車、いい仕上がりだった。明日から、あの車が大阪の道路で働くんだ。', clock: '17:20' },
    { bg: 'evening', who: 'makabe', face: 'explain', text: '今日は、1台の車ができるまでを全部見てもらった。ふだんは、それぞれの部門のプロが受け持ってるんだ。' },
    { bg: 'evening', who: 'makabe', face: 'explain', route: 'hs', text: 'まずは研修で基礎から。先輩について現場を覚えて、トヨタサービス検定に挑戦。グループの施設で学べば、3級整備士の資格にもつながる。', card: 'kengaku' },
    { bg: 'evening', who: 'makabe', face: 'smile', route: 'hs', text: 'キミは、どの仕事がいちばん楽しかった？ 工場見学会で、本物も見においでよ。' },
    { bg: 'evening', who: 'makabe', face: 'explain', route: 'career', text: 'うちは途中から入った人が半分以上。未経験で入って、研修で覚えて、資格を取れば資格手当もつく。', card: 'tsukin' },
    { bg: 'evening', who: 'makabe', face: 'smile', route: 'career', text: '{bg}の経験も、ちゃんと生きてた。気になった部門から、はじめればいい。' },
    { bg: 'nightwork', who: 'narr', voice: 'v_night', clock: '', text: '次の日の夜。キミも手伝った車が、大阪の道路で働きはじめた。' },
  ],
};

// 会社カード（遊びの中で手に入る。最後に一覧で見る）
export const CARDS = {
  kasou: { title: 'ふつうの車を「仕事の車」に', text: '棚・床・回転灯・リフト・幌などを取り付ける「2次架装」が仕事の中心。消防の指揮車、道路作業車、採血車、霊柩車など、架装の種類は22。', img: 'card_kasou' },
  dealer: { title: 'トヨタ販売店のための工場', text: '1960年設立。大阪トヨペットグループの一員。販売店から依頼を受けて、車を仕上げる「プロのための工場」。', img: 'card_dealer' },
  bumon: { title: '溶接部門と木工部門', text: '本社工場（寝屋川市）は溶接部門と木工部門に分かれ、20代〜50代の職人がチームで1台を仕上げる。', img: 'card_bumon' },
  neya: { title: '月に2,500台以上', text: '寝屋川工場はトヨタ販売店の専属工場。車検・点検・整備・鈑金塗装。目で見て、ゲージで測って、診断機も使って1台ずつ点検する。', img: 'card_neya' },
  anzen: { title: '無事故・無違反チャレンジ', text: '無事故・無違反チャレンジコンテストへの参加や、年1回の交通安全講習。安全をみんなで大事にしている。', img: 'card_anzen' },
  mikeiken: { title: '未経験・無資格でもOK', text: '資格がない状態から入社した先輩が多数。整備士・溶接の資格取得を会社が支援する。', img: 'card_mikeiken' },
  kenshu: { title: '研修でイチから', text: '新入社員のビジネス基礎研修、エンジニアの技術研修。整備士をめざす人はグループ会社の教育制度に参加できる。', img: 'card_kenshu' },
  bonus: { title: 'ボーナスは年3回', text: '賞与は7月・12月・3月の年3回。資格手当・食事手当などの手当も。', img: 'card_bonus' },
  yasumi: { title: '日曜・祝日休み／転勤なし', text: '勤務は9:00〜17:20。日曜・祝日・夏季休暇など（年間休日116日・会社カレンダーによる）。転勤なし。', img: 'card_yasumi' },
  ryokou: { title: '社員旅行はハワイや沖縄', text: '懇親会・忘年会・社員旅行（ハワイ、沖縄など）。', img: 'card_ryokou' },
  chuto: { title: '中途入社が半分以上', text: '社員の半分以上が中途入社。いろいろな前職の人が活躍している。', img: 'card_chuto' },
  shikaku: { title: '働きながら資格を取る', text: 'トヨタの技術検定に沿って学び、グループの施設で3級整備士の実技を学べる。資格取得支援制度あり。', img: 'card_shikaku' },
  nagaku: { title: '長く働ける', text: '女性整備士の採用、産休・育休、65歳以上の継続雇用。退職金・確定拠出年金・再雇用制度も。', img: 'card_nagaku' },
  kengaku: { title: '会社説明会・工場見学会', text: '新卒の採用では、会社説明会や工場見学会がある。本物の溶接や整備を、自分の目で見られる。', img: 'card_kengaku' },
  tsukin: { title: '転勤なし・車通勤OK', text: '転勤がないので、地元で長く働ける。車通勤もできる。中途入社が半分以上の職場。', img: 'card_tsukin' },
  camper: { title: 'オリジナルのキャンピングカー', text: '自社オリジナルのキャンピングカーも製作。ハイエースやコースターをベースに、ベッドや冷蔵庫を備えた1台に。', img: 'card_camper' },
};
export const CARD_ORDER = ['kasou', 'dealer', 'mikeiken', 'kenshu', 'anzen', 'bumon', 'bonus', 'yasumi', 'ryokou', 'neya', 'chuto', 'shikaku', 'nagaku', 'kengaku', 'tsukin', 'camper'];

// 向いている職場（結果画面）
export const FITS = {
  weld: { name: '本社工場 溶接部門', text: 'ブレずに、丁寧に。火花の中で形をつくる職人タイプ。' },
  wood: { name: '本社工場 木工部門', text: '測る・切る・留めるが正確。ピタッと収める仕上げ上手。' },
  inspect: { name: '寝屋川工場 整備', text: '小さな異常も見のがさない。車と人の安全を守る点検のプロ。' },
  plan: { name: '営業・図面／完成検査', text: 'お客さまの困りごとを読みとって、形にする段取り上手。' },
};

// ---------- 乱数（seed で毎回同じにできる） ----------
export function seededRandom(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (arr, rnd) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 点 p を線分 a→b に落としたときの割合 t（0〜1）と距離
function project(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2, 0, 1);
  const q = [a[0] + dx * t, a[1] + dy * t];
  return { t, d: dist(p, q), len: Math.sqrt(L2) };
}

// ---------- ゲーム本体 ----------
export function createGame({ config = CONFIG, random = Math.random } = {}) {
  const C = config;
  const rnd = random;
  const s = {};
  const emit = (type, data = {}) => { s.events.push({ type, ...data }); scoreEvent(type, data); };
  function perkOn(stage) { const B = s.route && s.bgPick && BACKGROUNDS[s.route].opts[s.bgPick]; return !!B && B.stage === (stage || s.phase); }
  function award(n, label, quiet = false) {
    if (n <= 0) return;
    const S0 = s.score;
    if (perkOn()) { const add = Math.round(n * (C.perkMult - 1)); n += add; s.perkPts += Math.round(add * (1 + Math.min(S0.combo, C.comboMax) * C.comboStep)); } // 得意の作業は点が1.3倍
    const mult = 1 + Math.min(S0.combo, C.comboMax) * C.comboStep;
    const got = Math.round(n * mult);
    S0.pts += got; S0.parts[s.phase] = (S0.parts[s.phase] || 0) + got;
    if (!quiet) { S0.combo++; S0.maxCombo = Math.max(S0.maxCombo, S0.combo); } // 小さな点はコンボを数えない
    s.events.push({ type: 'pts', n: got, label, combo: S0.combo, mult, quiet });
  }
  function checkSkill(type) {
    if (s.bgUsed || !s.route || !s.bgPick) return;
    const B = BACKGROUNDS[s.route].opts[s.bgPick];
    if (!B || B.stage !== s.phase || B.on !== type) return;
    s.bgUsed = true;
    say(B.text, 'smile', B.who);
    emit('skillLive', { id: s.bgPick });
  }
  function scoreEvent(type, d) {
    if (type !== 'skillLive') checkSkill(type);
    const P = C.points;
    switch (type) {
      case 'miss': if (s.score.combo >= 3) s.events.push({ type: 'comboBreak', combo: s.score.combo }); s.score.combo = 0; break;
      case 'place': award(P.place, 'ピタッ！'); break;
      case 'stamp': award(P.stamp, '図面OK'); break;
      case 'wear': award(P.wear, '装着'); break;
      case 'tack': award(P.tack, '仮付け'); break;
      case 'seamDone': award(d.q >= 0.9 ? P.seam : d.q >= 0.75 ? Math.round(P.seam * 0.55) : Math.round(P.seam * 0.3), d.q >= 0.9 ? 'きれいなビード' : '溶接OK'); break; // きれいなほど大きく伸びる
      case 'measured': award(P.measured[d.grade] || 100, d.grade === 'perfect' ? 'ピッタリ' : '採寸OK'); break;
      case 'cut': award(d.q >= 0.85 ? P.cut[0] : d.q >= 0.65 ? P.cut[1] : P.cut[2], d.q >= 0.85 ? 'きれいな切り口' : '切断OK'); break;
      case 'placed': award(P.placed, 'はめ込み'); break;
      case 'bumpFlat': award(150, 'ツライチ'); break;
      case 'beadGood': award(20, 'ちょうどいい速さ', true); break;
      case 'grindClean': award(400, 'きれいな仕上げ'); break;
      case 'guided': award(d.grade === 'perfect' ? 200 : d.grade === 'good' ? 140 : 70, d.grade === 'perfect' ? '定規ピッタリ' : '定規OK'); break;
      case 'screw': award(P.screw, 'ビス'); break;
      case 'found': award(P.found, '異常を発見'); break;
      case 'ok': award(P.ok, 'ヨシ！'); break;
      case 'checked': award(P.checked, '依頼書どおり'); break;
      case 'tested': award(d.bad ? 300 : 120, d.bad ? '異常を発見' : '確認'); break;
      case 'fix': award(P.fix, '直した'); break;
      case 'deliver': award(P.deliver, '納車'); break;
      case 'skillLive': s.perkPts += 200; award(200, '経験が生きた'); break;
      default: break;
    }
  }

  function reset() {
    Object.keys(s).forEach((k) => delete s[k]);
    Object.assign(s, {
      phase: 'title', step: 0, time: 0, playTime: 0, lockT: 0, events: [],
      route: null, // hs（高卒）・career（転職）
      bgPick: null, bgUsed: false, perkPts: 0, // 選んだ経歴・それが生きる場面がもう来たか・得意で増えた点
      talk: null, plan: null, weld: null, wood: null, inspect: null, final: null,
      cards: [], // 手に入れたカード
      score: { pts: 0, combo: 0, maxCombo: 0, parts: {} }, stageT: 0,
      asked: [], // お昼に聞いたこと
      stats: {}, // 場面ごとの点（0〜1）と★
      result: null,
      senpai: null, // 先輩のひとこと（画面が出す）
      // この回の「当たり」（seed で変わる）
      bad: shuffle(C.inspect.points, rnd).slice(0, C.inspect.badCount),
      defect: C.final.defects[Math.floor(rnd() * C.final.defects.length)],
      decoys: shuffle(C.plan.decoys, rnd).slice(0, C.plan.decoyCount),
    });
  }

  const say = (text, face = 'normal', who) => { s.senpai = { text, face, who: who || (s.phase === 'inspect' ? 'hinata' : 'makabe'), t: s.time }; emit('senpai', { text, face }); };
  const giveCard = (id) => { if (id && !s.cards.includes(id)) { s.cards.push(id); emit('card', { id }); } };

  // ---------- 場面の準備 ----------
  function enter(idx) {
    s.step = idx;
    const f = FLOW[idx];
    s.phase = f.kind;
    s.lockT = C.lock;
    s.stageT = 0;
    s.senpai = null;
    emit('phase', { phase: f.kind, clock: f.clock });
    if (f.kind === 'talk') {
      const lines = (TALKS[f.id] || []).filter((l) => !l.route || l.route === s.route);
      s.talk = { id: f.id, lines, i: 0, extra: null };
      onLine();
    } else if (f.kind === 'plan') {
      s.plan = { order: shuffle([...C.plan.needs, ...s.decoys], rnd), done: [], holding: null, miss: 0, slotMiss: 0, t: 0, stamped: false, sub: 'pick' };
    } else if (f.kind === 'weld') {
      s.weld = {
        sub: 'ppe', ppeOrder: shuffle([...C.weld.ppeNeed, ...C.weld.ppeDecoy], rnd), worn: [], ppeMiss: 0,
        tacked: [], seam: 0, prog: 0, down: false, last: null, cells: C.weld.seams.map(() => new Array(C.weld.cells).fill(0)),
        speed: 0, spdAvg: 0, warn: null, ground: 0, t: 0, slowT: 0,
      };
    } else if (f.kind === 'wood') {
      s.wood = {
        sub: 'measure', tape: 0, holding: false, measureErr: null, tries: 0,
        guide: { y: C.wood.guideStart, drag: false, tries: 0, err: null }, cut: { prog: 0, cells: new Array(C.wood.sawCells).fill(0), spd: 0, speed: 0, down: false, fast: 0, q: null, stopT: 0 }, cutDev: null,
        board: { x: C.wood.boardStart[0], y: C.wood.boardStart[1], placed: false }, placeTries: 0,
        screwed: [], screwMiss: 0, t: 0,
      };
    } else if (f.kind === 'inspect') {
      s.inspect = { open: null, checked: {}, examined: {}, miss: 0, falseAlarm: 0, found: 0, t: 0 };
    } else if (f.kind === 'final') {
      s.final = { checked: [], fixed: false, open: null, fixing: false, tested: false, result: null, retest: false, delivered: false, miss: 0, fa: 0, over: 0, fixTries: 0, t: 0, sub: 'check' };
    } else if (f.kind === 'result') {
      s.result = makeResult();
    }
  }
  function next() { if (s.step < FLOW.length - 1) enter(s.step + 1); }

  function onLine() {
    const L = s.talk.extra ? s.talk.extra[s.talk.i] : s.talk.lines[s.talk.i];
    if (L && L.card) giveCard(L.card);
  }
  function curLine() { if (!s.talk) return null; return s.talk.extra ? s.talk.extra[s.talk.i] : s.talk.lines[s.talk.i]; }

  // ---------- 操作 ----------
  const ready = () => s.lockT <= 0;
  const actions = {
    start() { if (s.phase === 'title') { emit('start'); next(); } },
    select(route) { if (s.phase === 'select' && ready() && !s.route && (route === 'hs' || route === 'career')) { s.route = route; s.lockT = 0.3; emit('route', { route }); } },
    perk(stage) { return perkOn(stage); },
    background(id) { if (s.phase === 'select' && ready() && s.route && BACKGROUNDS[s.route].opts[id]) { s.bgPick = id; next(); } },
    // 会話をすすめる
    tap() {
      if (s.phase !== 'talk' || !ready()) return;
      const L = curLine();
      if (!L || L.choice) return; // 選ぶ行は choose() で
      s.lockT = 0.12;
      if (s.talk.extra) {
        s.talk.i++;
        if (s.talk.i >= s.talk.extra.length) { s.talk.extra = null; s.talk.i = s.talk.back; }
        else { onLine(); return; }
        onLine();
        return;
      }
      s.talk.i++;
      if (s.talk.i >= s.talk.lines.length) { next(); return; }
      onLine();
    },
    // お昼：聞きたいことを選ぶ（id='go' で午後へ）
    choose(id) {
      if (s.phase !== 'talk' || !ready()) return;
      const L = curLine();
      if (!L || !L.choice) return;
      if (id === 'go') { if (s.asked.length) next(); return; }
      if (!L.choice.find((c) => c.id === id) || s.asked.includes(id)) return;
      s.asked.push(id);
      s.lockT = 0.12;
      s.talk.back = s.talk.i;
      s.talk.extra = TALKS.lunchAnswers[id];
      s.talk.i = 0;
      onLine();
    },

    // ① 部品を選ぶ
    pick(id) {
      const P = s.plan;
      if (s.phase !== 'plan' || !ready() || P.sub !== 'pick' || P.done.includes(id) || !P.order.includes(id)) return;
      if (!C.plan.needs.includes(id)) {
        P.miss++;
        emit('miss', { what: 'pick', id });
        if (id === 'bed') { say('それはキャンピングカーの装備。実はうち、オリジナルのキャンピングカーも作ってるんだ。でも今回の依頼書には書いてないよ', 'stop'); giveCard('camper'); return; } // かくしカード
        say(`それは${PARTS[id].for}の装備。今回の依頼書には書いてないよ`, 'stop');
        return;
      }
      P.holding = id; P.sub = 'slot';
      emit('pick', { id });
      if (P.done.length === 0) say(`${PARTS[id].name}は、どこに付ける？ 光っている場所から選ぼう`, 'explain');
    },
    // ① 取り付ける場所を選ぶ
    slot(slotId) {
      const P = s.plan;
      if (s.phase !== 'plan' || !ready() || P.sub !== 'slot' || !P.holding) return;
      if (slotId === 'cancel') { P.holding = null; P.sub = 'pick'; return; }
      if (!SLOTS[slotId]) return;
      const want = PARTS[P.holding].slot;
      if (slotId !== want) {
        P.slotMiss++;
        emit('miss', { what: 'slot', id: P.holding, slot: slotId });
        say(`${PARTS[P.holding].name}は「${SLOTS[want]}」に付けるよ`, 'kind');
        return;
      }
      P.done.push(P.holding);
      emit('place', { id: P.holding, slot: slotId, good: true });
      P.holding = null; P.sub = 'pick';
      if (P.done.length === C.plan.needs.length) { P.sub = 'stamp'; say('全部の困りごとに、答えが出たね。図面に確認のハンコを押そう', 'smile'); }
    },
    stamp() {
      const P = s.plan;
      if (s.phase !== 'plan' || !ready() || P.sub !== 'stamp') return;
      P.stamped = true; P.sub = 'done';
      emit('stamp');
      finishStage('plan');
    },

    // ② 保護具を選ぶ
    wear(id) {
      const W = s.weld;
      if (s.phase !== 'weld' || !ready() || W.sub !== 'ppe' || W.worn.includes(id) || !PPE[id]) return;
      if (!PPE[id].ok) { W.ppeMiss++; emit('miss', { what: 'ppe', id }); say(PPE[id].why, 'stop'); return; }
      W.worn.push(id); emit('wear', { id });
      if (C.weld.ppeNeed.every((x) => W.worn.includes(x))) { W.sub = 'tack'; W.tackT0 = W.t; s.lockT = 0.4; say('よし、準備OK。まずは4つの角を「仮付け」。光っている角を押そう', 'explain'); }
    },
    // ② 仮付け：押した位置
    tack(x, y) {
      const W = s.weld;
      if (s.phase !== 'weld' || !ready() || W.sub !== 'tack') return;
      let k = C.weld.tacks.findIndex((p, i) => !W.tacked.includes(i) && dist(p, [x, y]) < C.weld.tackR);
      if (k < 0 && W.t - (W.tackT0 ?? (W.tackT0 = W.t)) > C.weld.tackAssist) k = C.weld.tacks.findIndex((p, i) => !W.tacked.includes(i));
      if (k < 0) return;
      W.tacked.push(k); emit('tack', { k });
      if (W.tacked.length === C.weld.tacks.length) { W.sub = 'bead'; W.seamT0 = W.t; s.lockT = 0.5; say('次は本溶接。青く光るお手本の点が進むから、同じ速さでついていこう', 'explain'); }
    },
    // ② 本溶接・グラインダー：指の位置（down=false で指を離した）
    touch(x, y, down) {
      if (s.phase === 'weld') weldTouch(x, y, down);
      else if (s.phase === 'wood') woodTouch(x, y, down);
    },

    // ③ メジャー・丸ノコ：押している／離した
    hold(on) {
      const D = s.wood;
      if (s.phase !== 'wood' || !ready()) return;
      if (D.sub === 'measure') {
        if (on && !D.holding) { D.holding = true; D.tape = 0; emit('tape'); }
        else if (!on && D.holding) { D.holding = false; judgeMeasure(); }
      }
    },
    // ③ 丸ノコのかじ（-1〜1。指の左右）

    // ③ ビスを留める
    screw(x, y) {
      const D = s.wood;
      if (s.phase !== 'wood' || !ready() || D.sub !== 'screw') return;
      let k = C.wood.screws.findIndex((p, i) => !D.screwed.includes(i) && dist(p, [x, y]) < C.wood.screwR);
      if (k < 0) return;
      const want = D.screwed.length;
      if (k !== want && D.screwMiss >= C.wood.screwAssist) k = want; // 何度も間違えたら、押した所を次の番号として留める
      if (k !== want) {
        D.screwMiss++; emit('miss', { what: 'screw' });
        say('番号の順に留めよう。ボルトは対角の順に締めると、板がずれずに均等に固定できる', 'kind');
        return;
      }
      D.screwed.push(k); emit('screw', { k });
      if (D.screwed.length === C.wood.screws.length) { D.sub = 'done'; finishStage('wood'); }
    },

    // ④ 点検：場所をひらく／確かめる／判断する
    open(id) {
      const I = s.inspect;
      if (s.phase !== 'inspect' || !ready() || !POINTS[id] || I.open || I.checked[id]) return;
      I.open = id; emit('open', { id });
    },
    examine() {
      const I = s.inspect;
      if (s.phase !== 'inspect' || !I.open) return;
      if (!I.examined[I.open]) { I.examined[I.open] = true; emit('examine', { id: I.open, bad: s.bad.includes(I.open) }); }
    },
    judge(isBad) {
      const I = s.inspect;
      if (s.phase !== 'inspect' || !ready() || !I.open || !I.examined[I.open]) return;
      const id = I.open;
      const truth = s.bad.includes(id);
      if (truth && !isBad) {
        I.miss++; emit('miss', { what: 'inspect', id });
        say('待って。もう一度よく見て。小さな異常が、大きな事故につながるよ', 'stop', 'hinata');
        return;
      }
      if (!truth && isBad) {
        I.falseAlarm++; emit('miss', { what: 'false', id });
        say('それは大丈夫、正常だよ。でも「迷ったら聞く」は正解！', 'kind', 'hinata');
      }
      I.checked[id] = truth ? 'bad' : 'ok';
      if (truth) { I.found++; emit('found', { id }); say('よく見つけたね！ すぐ報告。交換するかは、基準に沿って販売店さんと決めるよ', 'smile', 'hinata'); }
      else emit('ok', { id });
      I.open = null; s.lockT = 0.25;
      if (C.inspect.points.every((p) => I.checked[p])) finishStage('inspect');
    },

    // ⑤ 完成検査：場所を選ぶ → 手を動かして確かめる（test）→ 問題なければ OK（verdict）／直す所があれば手で直す（fix）
    check(id) {
      const F = s.final;
      if (s.phase !== 'final' || !ready() || F.sub !== 'check' || !C.final.checks.includes(id) || F.checked.includes(id) || F.open) return;
      F.open = id; F.fixing = false; F.tested = false; F.result = null; F.fixTries = 0; emit('openCheck', { id });
    },
    test() {
      const F = s.final;
      if (s.phase !== 'final' || !ready() || !F.open || F.tested) return;
      const id = F.open;
      const bad = id === s.defect && !F.fixed;
      F.tested = true; F.result = bad ? 'bad' : 'ok';
      emit('tested', { id, bad });
      if (bad) { F.fixing = true; emit('defect', { id }); say(defectText(id), 'stop'); }
    },
    verdict() {
      const F = s.final;
      if (s.phase !== 'final' || !ready() || !F.open || !F.tested || F.fixing) return;
      const id = F.open;
      if (F.retest) { F.retest = false; emit('recheck', { id }); say('よし、直った。見つけたら、その場で直して、もう一度確かめる。それが完成検査だ', 'smile'); }
      F.checked.push(id); F.open = null; emit('checked', { id }); s.lockT = 0.2;
      afterCheck();
    },
    // q：'good'＝ちょうどよく直せた ／ 'over'＝締めすぎ（やり直し。3回目は先輩が手をそえる）
    fix(q = 'good') {
      const F = s.final;
      if (s.phase !== 'final' || !ready() || !F.open || !F.fixing) return;
      if (q === 'over' && F.fixTries < 2) {
        F.fixTries++; F.over++; emit('miss', { what: 'over', id: F.open });
        say('締めすぎ！ ねじ山をいためてしまう。いったんゆるめて、カチッと鳴ったら止めよう', 'stop');
        return;
      }
      // 直した → 本物の完成検査と同じく、もう一度確かめ直す（確かめて「ヨシ」で終わり）
      F.fixed = true; F.fixing = false; F.tested = false; F.result = null; F.retest = true; emit('fix', { id: F.open, q });
      say('直した。でも、直したら必ずもう一度確かめる。もう一回やってみよう', 'explain');
    },
    deliver() {
      const F = s.final;
      if (s.phase !== 'final' || !ready() || F.sub !== 'deliver') return;
      F.delivered = true; F.sub = 'done'; emit('deliver');
      finishStage('final');
    },

    // 場面の終わりの「次へ」
    proceed() {
      if (!ready()) return;
      if (['plan', 'weld', 'wood', 'inspect', 'final'].includes(s.phase) && s.stats[s.phase]) next();
      else if (['result', 'cards'].includes(s.phase)) next();
    },
    restart() { reset(); emit('restart'); },
  };

  function defectText(id) {
    return {
      beacon: '光らない…！ 配線のコネクタが、奥まで差しこまれていないぞ。つなぎ直そう',
      shelf: '揺れた…！ 棚を留めるボルトが1本ゆるんでいる。レンチで締め直そう',
      hook: '浮いた…！ フックを留めるボルトがゆるんでいる。レンチで締め直そう',
    }[id];
  }
  function afterCheck() {
    const F = s.final;
    if (C.final.checks.every((c) => F.checked.includes(c))) { F.sub = 'deliver'; say('全部依頼書どおり。販売店さんに引き渡そう！', 'smile'); }
  }

  // ② 本溶接・グラインダー
  function weldTouch(x, y, down) {
    const W = s.weld;
    if (!ready()) return;
    if (W.sub === 'bead') {
      if (!down) { if (W.down) emit('arc', { on: false }); W.down = false; W.last = null; return; }
      const sm = C.weld.seams[W.seam];
      if (!W.assist && W.t - (W.seamT0 ?? W.t) > C.weld.assistAfter) { W.assist = true; say('一緒にやろう。指を置いたままにすれば、先輩が手をそえるよ', 'kind'); }
      if (W.assist) { if (!W.down) { W.down = true; emit('arc', { on: true }); } W.warn = null; return; }
      const pr = project([x, y], sm.a, sm.b);
      if (!W.down) {
        // 指を置いた：いまの先端の近くなら つづきから
        const tip = [sm.a[0] + (sm.b[0] - sm.a[0]) * W.prog, sm.a[1] + (sm.b[1] - sm.a[1]) * W.prog];
        if (dist([x, y], tip) > C.weld.grab) { W.warn = 'start'; return; }
        W.down = true; W.last = { t: W.t, pt: W.prog }; W.warn = null;
        emit('arc', { on: true });
      }
      if (pr.d > C.weld.reach) { W.warn = 'off'; return; }
      W.warn = null;
      // 先へ進んだ分だけ溶接する（戻しても消えない）
      if (pr.t > W.prog) {
        const step = Math.min(pr.t - W.prog, C.weld.maxStep);
        const a = W.prog, b = W.prog + step;
        W.prog = b;
        const n = C.weld.cells;
        for (let c = Math.floor(a * n); c < Math.min(n, Math.ceil(b * n)); c++) W.cells[W.seam][c] = Math.max(W.cells[W.seam][c], 0.001);
      }
      return;
    }
    if (W.sub === 'grind') {
      if (!down) { W.lastP = null; W.flatB = null; if (W.down) emit('grinder', { on: false }); W.down = false; return; }
      const sm = C.weld.seams[0];
      const pr = project([x, y], sm.a, sm.b);
      if (!W.down) { W.down = true; emit('grinder', { on: true }); }
      if (!W.grindT0) W.grindT0 = W.t;
      const moved = W.lastP ? Math.min(0.06, dist([x, y], W.lastP)) : 0;
      W.lastP = [x, y];
      W.grinding = null;
      const help = W.t - W.grindT0 > 20; // 手こずったら先輩が手をそえる（線の上なら、残っている盛り上がりを削れる）
      if (pr.d < (W.t - W.grindT0 > 40 ? 0.5 : 0.07) && moved > 0) {
        const b = help ? W.bumps.filter((q) => q.h > 0.02).sort((u, v) => Math.abs(u.p - pr.t) - Math.abs(v.p - pr.t))[0] : W.bumps.find((q) => Math.abs(q.p - pr.t) < C.weld.bumpR);
        if (!b || b.h > 0) W.flatB = null;
        if (b) {
          W.grinding = b;
          if (b.h > 0) { b.h = Math.max(0, b.h - moved * C.weld.grindRate); if (b.h === 0) emit('bumpFlat', { p: b.p }); }
          else {
            // 平らになった所に、とどまって削り続けたときだけ「削りすぎ」（通りすぎるだけなら大丈夫）
            if (W.flatB !== b) { W.flatB = b; W.flatT0 = W.t; }
            b.over = W.t - W.flatT0;
            if (b.over > C.weld.overLimit && !b.gouged) { b.gouged = true; W.gouge++; emit('miss', { what: 'gouge' }); say('削りすぎ！ 平らになったら次へ。えぐれると、そこが弱くなる', 'stop'); }
          }
        }
      }
      if (W.bumps.every((q) => q.h <= 0.02)) { W.sub = 'done'; W.down = false; emit('grinder', { on: false }); if (!W.gouge) emit('grindClean'); finishStage('weld'); }
    }
  }
  // 溶接の速さと出来を、時間の刻みごとに記録
  function weldTick(dt) {
    const W = s.weld;
    W.t += dt;
    if (W.sub !== 'bead') return;
    const sm = C.weld.seams[W.seam];
    // 速さ（直近0.3秒のなめらかな平均）
    if (!W._p) W._p = W.prog;
    const v = (W.prog - W._p) / dt;
    W._p = W.prog;
    W.spdAvg += (v - W.spdAvg) * Math.min(1, dt / 0.3);
    W.speed = W.spdAvg / C.weld.ideal; // 1 がちょうど
    // お手本の点：指を置いている間、ちょうどいい速さで進む（指より先に行きすぎたら待つ）
    if (W.down && W.warn == null) W.guide = Math.min(1, Math.min((W.guide || W.prog) + C.weld.ideal * dt, W.prog + 0.12));
    if (W.assist && W.down) {
      const a = W.prog, b = Math.min(1, W.prog + C.weld.ideal * dt);
      W.prog = b;
      const n = C.weld.cells;
      for (let c = Math.floor(a * n); c < Math.min(n, Math.ceil(b * n)); c++) W.cells[W.seam][c] = 0.8;
    }
    if (W.down && W.warn == null) {
      // いまの先端のマスに出来を書く：ちょうど＝1、速すぎ＝細い（0.45）、遅すぎ＝もりすぎ（0.6）
      const n = C.weld.cells;
      const c = Math.min(n - 1, Math.floor(W.prog * n));
      const hi = C.weld.goodHi * (perkOn('weld') ? 1.3 : 1), lo = C.weld.goodLo * (perkOn('weld') ? 0.75 : 1); // 得意なら幅が広い
      const q = W.speed > hi ? Math.max(0.45, 1 - (W.speed - hi) / hi * 0.9) : W.speed < lo ? Math.max(0.6, 1 - (lo - W.speed) / lo * 0.8) : 1; // 外れるほど少しずつ下がる
      if (W.speed > 0.15) W.cells[W.seam][c] = Math.max(W.cells[W.seam][c] > 0.001 ? W.cells[W.seam][c] * 0.7 + q * 0.3 : q, 0.001);
      if (c !== W.lastCell) { if (W.lastCell != null && c > W.lastCell && W.cells[W.seam][W.lastCell] >= 0.9) { W.goodRun = (W.goodRun || 0) + 1; if (W.goodRun % 4 === 0) emit('beadGood'); } W.lastCell = c; }
      if (W.speed <= 0.15) { W.slowT += dt; } else W.slowT = 0;
      if (W.slowT > 1.2) { W.slowT = 0; W.cells[W.seam][c] = Math.min(W.cells[W.seam][c] || 0.6, 0.6); emit('blob'); }
    }
    if (W.prog >= 0.999) {
      // 線が終わった：のこりのマスを うめる
      W.cells[W.seam] = W.cells[W.seam].map((q) => (q < 0.01 ? 0.6 : q));
      emit('seamDone', { k: W.seam, q: mean(W.cells[W.seam]) });
      W.seam++; W.lastCell = null; W.prog = 0; W._p = 0; W.down = false; W.last = null; W.spdAvg = 0; W.speed = 0; W.seamT0 = W.t; W.guide = 0;
      emit('arc', { on: false });
      s.lockT = 0.4;
      if (W.seam >= C.weld.seams.length) {
        W.sub = 'grind'; W.lastP = null; W.gouge = 0; W.bumps = C.weld.bumps.map((p) => ({ p, h: 1, over: 0, gouged: false }));
        const q = W.cells.flat().reduce((a, b) => a + b, 0) / (C.weld.cells * C.weld.seams.length);
        say('棚板の上は物が当たる面。グラインダーを少し傾けて軽く当て、盛り上がった所（光る印）だけを平らに。削りすぎない', q > 0.85 ? 'smile' : 'explain');
      }
    }
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  // ③ 木工
  function judgeMeasure() {
    const D = s.wood;
    const err = Math.abs(D.tape - C.wood.target);
    D.tries++;
    const g = C.wood.measureGrades.find(([lim]) => err <= lim * (perkOn('wood') ? 1.8 : 1));
    if (!g && D.tries < 3) { emit('miss', { what: 'measure', err }); say(`${Math.round(D.tape)}mm。1800mmぴったりで止めよう。もう一回！`, 'kind'); D.tape = 0; return; }
    D.measureErr = err;
    emit('measured', { grade: g ? g[1] : 'ok', err, mm: Math.round(D.tape) });
    if (!g) { D.tape = C.wood.target; say('1800mmはここ。一緒に印を付けよう', 'kind'); }
    D.sub = 'guide'; s.lockT = 0.6;
    D.markY = C.wood.board.y1 - (Math.min(D.tape, C.wood.tapeMax) / C.wood.tapeMax) * (C.wood.board.y1 - C.wood.board.y0); // 墨線
    say('まっすぐ切るには、丸ノコ定規を使う。丸ノコは定規に沿って走るから、刃が通る線（赤い点線）が墨線に重なる所に定規を置こう', 'explain');
  }
  function woodTick(dt) {
    const D = s.wood;
    D.t += dt;
    if (D._ls !== D.sub) { D._ls = D.sub; D.subT = 0; } D.subT += dt; // いまの手順に入ってからの時間（手こずったら先輩が手をそえる）
    if (D.sub === 'measure' && D.holding) {
      D.tape = Math.min(C.wood.tapeMax, D.tape + C.wood.tapeSpeed * dt);
      if (D.tape >= C.wood.tapeMax) { D.holding = false; judgeMeasure(); }
    } else if (D.sub === 'cut') {
      const K = D.cut;
      // 送りの速さ（なめらかに）
      if (K._p == null) K._p = K.prog;
      const v = (K.prog - K._p) / dt; K._p = K.prog;
      K.spd += (v - K.spd) * Math.min(1, dt / 0.3);
      K.speed = K.spd / C.wood.sawIdeal;
      if (K.down && K.speed > 0.15) {
        const c = Math.min(C.wood.sawCells - 1, Math.floor(K.prog * C.wood.sawCells));
        const q = K.speed > C.wood.sawGoodHi ? 0.4 : K.speed < C.wood.sawGoodLo ? 0.75 : 1; // 速すぎ＝はさまり・キックバックのおそれ／遅すぎ＝焦げ
        K.cells[c] = K.cells[c] ? K.cells[c] * 0.7 + q * 0.3 : q;
        if (K.speed > C.wood.sawGoodHi * 1.25) { K.fast += dt; if (K.fast > 0.5 && !K.warned) { K.warned = true; emit('miss', { what: 'sawfast' }); say('速すぎる！ 刃がはさまると、丸ノコがはね返る（キックバック）。一定の速さで', 'stop'); } }
      }
    } else if (D.sub === 'stop') {
      // 刃が完全に止まるまで、持ち上げずに待つ
      D.cut.stopT += dt;
      if (D.cut.stopT >= C.wood.sawStop) { D.sub = 'place'; s.lockT = 0.3; emit('sawStopped'); say('刃が止まった。切れた板を、荷室の床にはめ込もう', 'smile'); }
    }
  }
  function woodTouch(x, y, down) {
    const D = s.wood;
    if (!ready()) return;
    const BD = C.wood.board;
    if (D.sub === 'guide') {
      const G = D.guide;
      const target = D.markY - C.wood.guideOff;
      // 画面のどこを押してもつかめる。指の動きに合わせて動き、ゆっくり動かすと細かく動く（最後の数mmを合わせやすく）
      if (down) {
        if (!G.drag) { G.drag = true; G.lastY = y; return; }
        const dy = y - G.lastY; G.lastY = y;
        const gain = clamp(Math.abs(dy) / 0.012, 0.2, 1);
        G.y = clamp(G.y + dy * gain, BD.y0, BD.y1);
        return;
      }
      if (!G.drag) return;
      G.drag = false;
      const mm = Math.abs(G.y - target) * (C.wood.tapeMax / (BD.y1 - BD.y0));
      if (mm > 30 && D.subT < 20) return; // まだ運んでいる途中
      G.tries++;
      const g = C.wood.guideGrades.find(([lim]) => mm <= lim * (perkOn('wood') ? 1.8 : 1));
      if (!g && G.tries < C.wood.guideAssist && D.subT < 20) { emit('miss', { what: 'guide' }); say(`刃の線が墨線から ${mm.toFixed(0)}mm ずれている。ぴったり重ねよう`, 'kind'); return; }
      if (!g) { G.y = target; say('ここだ。定規はクランプでしっかり固定する', 'kind'); }
      G.err = g ? mm : 10;
      emit('guided', { grade: g ? g[1] : 'ok', mm });
      D.sub = 'cut'; s.lockT = 0.5;
      say('スイッチを入れて、回転が上がったら、定規に沿わせて一定の速さで送ろう。指で丸ノコを右へ', 'explain');
      return;
    }
    if (D.sub === 'cut') {
      const K = D.cut;
      if (!down) { if (K.down) emit('saw', { on: false }); K.down = false; return; }
      const p = clamp((x - BD.x0) / (BD.x1 - BD.x0), 0, 1);
      if (!K.down) { if (Math.abs(p - K.prog) > (D.subT > 25 ? 2 : 0.12)) return; K.down = true; emit('saw', { on: true }); }
      if (p > K.prog) K.prog = Math.min(1, K.prog + Math.min(p - K.prog, 0.05));
      if (K.prog >= 0.999) {
        K.down = false; emit('saw', { on: false });
        K.cells = K.cells.map((q) => (q < 0.01 ? 0.75 : q));
        K.q = K.cells.reduce((a, b) => a + b, 0) / K.cells.length;
        const gq = D.guide.err <= 2 ? 1 : D.guide.err <= 5 ? 0.85 : 0.65;
        D.cutDev = (1 - K.q * gq) * 0.1; // 切り口のずれ・荒れ（点の計算用）
        emit('cut', { dev: D.cutDev, q: K.q });
        D.sub = 'stop'; K.stopT = 0;
        say('切れた。刃が完全に止まるまで、持ち上げずに待つ。回っているうちに持ち上げると危ない', 'explain');
      }
      return;
    }
    if (D.sub !== 'place') return;
    const B = D.board;
    if (down) {
      if (!B.drag) { if (dist([x, y], [B.x, B.y]) < 0.25) { B.drag = true; B.dx = B.x - x; B.dy = B.y - y; } return; }
      B.x = clamp(x + B.dx, 0, 1); B.y = clamp(y + B.dy, 0, 1);
      return;
    }
    if (!B.drag) return;
    B.drag = false;
    const [sx, sy] = C.wood.slot;
    if (dist([B.x, B.y], [sx, sy]) < C.wood.placeTol * 1.6 || D.placeTries >= C.wood.placeAssist) {
      B.x = sx; B.y = sy; B.placed = true; D.placeTries++;
      emit('placed', { err: dist([B.x, B.y], [sx, sy]) });
      D.sub = 'screw'; s.lockT = 0.3;
      say('ピタッ！ 車体の鉄板には新しく穴をあけない。純正のフックのボルト穴にボルトで共締め（対角の順）、継ぎ目の木材にビス。番号の順に', 'smile');
    } else { D.placeTries++; B.x = C.wood.boardStart[0]; B.y = C.wood.boardStart[1]; emit('miss', { what: 'place' }); say('光っている床の場所まで、板を運ぼう', 'kind'); }
  }

  // ---------- 場面ごとの点（0〜1）と★ ----------
  function finishStage(kind) {
    let acc = 1, safe = 1, care = 1, msg = '';
    if (kind === 'plan') {
      const P = s.plan;
      acc = clamp(1 - P.miss * 0.15 - P.slotMiss * 0.08, 0, 1);
      care = 1;
      msg = P.miss === 0 && P.slotMiss === 0 ? '依頼書どおり、ミスなし！' : '困りごとに合う装備を選べた';
    } else if (kind === 'weld') {
      const W = s.weld;
      const q = W.cells.flat().reduce((a, b) => a + b, 0) / (C.weld.cells * C.weld.seams.length);
      acc = clamp(q - (W.gouge || 0) * 0.12, 0, 1);
      safe = clamp(1 - W.ppeMiss * 0.25, 0, 1);
      care = clamp(q * 1.05, 0, 1);
      msg = q > 0.85 ? 'むらのない、きれいなビード！' : q > 0.7 ? 'しっかりつながった溶接' : '速さを一定にすると、もっときれいに';
    } else if (kind === 'wood') {
      const D = s.wood;
      const m = D.measureErr <= 8 ? 1 : D.measureErr <= 25 ? 0.85 : 0.65;
      const g = D.guide.err <= 2 ? 1 : D.guide.err <= 5 ? 0.85 : 0.65;
      const c = D.cut.q ?? 0.8;
      acc = clamp((m + g + c) / 3 - (D.tries - 1) * 0.05 - (D.guide.tries - 1) * 0.05, 0, 1);
      safe = clamp(1 - (D.cut.warned ? 0.25 : 0), 0, 1);
      care = clamp(1 - D.screwMiss * 0.12, 0, 1);
      msg = acc > 0.9 ? '1800mmぴったり、定規どおりのまっすぐな切り口！' : '床板がしっかり固定できた';
    } else if (kind === 'inspect') {
      const I = s.inspect;
      acc = clamp(1 - I.miss * 0.2 - I.falseAlarm * 0.1, 0, 1);
      safe = clamp(1 - I.miss * 0.25, 0, 1);
      care = 1;
      msg = I.miss === 0 ? '異常を見のがさなかった！' : '異常を見つけて報告できた';
    } else if (kind === 'final') {
      const F = s.final;
      acc = clamp(1 - F.over * 0.2, 0, 1); safe = 1; care = clamp(1 - F.over * 0.25, 0, 1);
      msg = F.over === 0 ? '動かして確かめて、直す所もピタッと直して納車！' : '依頼書どおりに仕上げて、納車！';
    }
    const score = (acc + safe + care) / 3;
    // ★は、その仕事でいちばん大事なことで決める
    let stars = 1;
    if (kind === 'plan') { const m = s.plan.miss + s.plan.slotMiss; stars = m === 0 ? 3 : m <= 2 ? 2 : 1; }
    else if (kind === 'weld') { const q = acc; stars = q >= 0.85 && s.weld.ppeMiss === 0 && !s.weld.gouge ? 3 : q >= 0.62 ? 2 : 1; }
    else if (kind === 'wood') { const D = s.wood; const pt = (D.measureErr <= 10 && D.tries === 1 ? 2 : D.measureErr <= 30 ? 1 : 0) + (D.guide.err <= 2 && D.guide.tries === 1 ? 1 : 0) + ((D.cut.q ?? 0) >= 0.85 && !D.cut.warned ? 1 : 0) + (D.screwMiss === 0 ? 1 : 0); stars = pt >= 5 ? 3 : pt >= 3 ? 2 : 1; }
    else if (kind === 'inspect') { const I = s.inspect; stars = I.miss === 0 && I.falseAlarm === 0 ? 3 : I.miss <= 1 && I.falseAlarm <= 1 ? 2 : 1; }
    else if (kind === 'final') { const F = s.final; stars = F.over === 0 ? 3 : F.over <= 1 ? 2 : 1; }
    const par = C.par[kind] || 60;
    const tb = Math.max(0, Math.round((par - s.stageT) / par * C.parBonus));
    if (tb > 0) { s.score.pts += tb; s.score.parts[kind] = (s.score.parts[kind] || 0) + tb; s.events.push({ type: 'pts', n: tb, label: '段取りボーナス', combo: s.score.combo, mult: 1 }); }
    if (stars === 3) { const pb = C.perfectBonus; s.score.pts += pb; s.score.parts[kind] = (s.score.parts[kind] || 0) + pb; s.events.push({ type: 'pts', n: pb, label: 'パーフェクト', combo: s.score.combo, mult: 1 }); } // ★3（ミスなし・きれい）のごほうび
    s.stats[kind] = { acc, safe, care, score, stars, msg, time: s.stageT, timeBonus: tb, pts: s.score.parts[kind] || 0 };
    emit('stageClear', { kind, stars, msg });
    s.lockT = 0.6;
  }

  function makeResult() {
    const ks = ['plan', 'weld', 'wood', 'inspect', 'final'];
    const st = ks.map((k) => s.stats[k]).filter(Boolean);
    const avg = (f) => (st.length ? st.reduce((a, x) => a + x[f], 0) / st.length : 0);
    const total = Math.round(avg('score') * 100);
    const stars = st.reduce((a, x) => a + x.stars, 0);
    // 向いている職場：plan と final はまとめて「営業・図面／完成検査」
    // 場面ごとのむずかしさの差をならす（ふつうの人の★の平均を引く。tools/check.mjs の「場面ごとの★の平均」）
    const base = { weld: 2.57, wood: 1.95, inspect: 2.62, plan: 2.4 };
    const sv = (k) => (s.stats[k] ? s.stats[k].stars - base[k] + s.stats[k].acc * 0.3 : -9);
    const fitScore = { weld: sv('weld'), wood: sv('wood'), inspect: sv('inspect'), plan: sv('plan') };
    const fit = Object.entries(fitScore).sort((a, b) => b[1] - a[1])[0][0];
    const max = ks.length * 3;
    const rank = stars >= max ? '職人級' : stars >= max - 2 ? '一人前' : stars >= max - 5 ? '頼れる新人' : 'のびしろ大';
    return { total, stars, maxStars: ks.length * 3, acc: avg('acc'), safe: avg('safe'), care: avg('care'), fit, rank, pts: s.score.pts, maxCombo: s.score.maxCombo, perkPts: s.perkPts };
  }

  // ---------- 時間を進める ----------
  function advance(dt) {
    s.time += dt;
    if (s.lockT > 0) s.lockT = Math.max(0, s.lockT - dt);
    if (['plan', 'weld', 'wood', 'inspect', 'final'].includes(s.phase) && !s.stats[s.phase]) { s.playTime += dt; s.stageT += dt; }
    if (s.phase === 'weld') weldTick(dt);
    else if (s.phase === 'wood') woodTick(dt);
    else if (s.phase === 'plan') s.plan.t += dt;
    else if (s.phase === 'inspect') s.inspect.t += dt;
    else if (s.phase === 'final') s.final.t += dt;
  }
  let acc = 0;
  // 実際の時間 dt を、一定の刻みに分けて進める（遅い端末でも時間がずれない。上限0.5秒）
  function tick(dt) {
    acc += Math.min(dt, 0.5);
    while (acc >= C.step) { advance(C.step); acc -= C.step; }
  }
  function takeEvents() { const e = s.events; s.events = []; return e; }
  // テスト用：その場面へ飛ぶ
  function jump(idx) { if (!s.route) s.route = 'hs'; if (!s.bgPick) s.bgPick = 'other'; enter(idx); }

  reset();
  return { state: s, actions, tick, advance, takeEvents, jump, curLine, FLOW };
}
