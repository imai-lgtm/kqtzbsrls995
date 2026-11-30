// 3D の車（Three.js）。形は Blender で作った models/van.glb・lift.glb、表面は横・前・後ろ・底の図を貼る
// 場面ごとに見せ方を変える：cad（①図面）・lift（④リフトで上げて点検）・final（⑤完成検査と納車）
// 指でドラッグ：cad・final は車がぐるっと回る（回転台）、lift はカメラが車のまわりを回る
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from './lib/jsm/environments/RoomEnvironment.js';
import { VAN } from './vanshape.js';

const L = VAN.L, W = VAN.W, H = VAN.H;
const CARGO = { x0: -2.28, x1: 0.18, y0: 0.62, y1: 1.84, z: 0.69 };
const LIFT_H = 1.6; // Blender の make_van.py と同じ（車の底が約1.87m）

export function createCar3D(canvas, { low = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  // 映りこみ（車の塗装・金属が、まわりの光を映す）
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 80);
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x6b7385, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3.5, 8, 5);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  sun.shadow.radius = 4; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.6); fill.position.set(-6, 3, -4); scene.add(fill);

  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  let dirty = true;
  const tex = (name, { srgb = true, repeat = false } = {}) => {
    const t = loader.load(`img/${name}.webp`, () => { dirty = true; });
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false; // glTF の UV に合わせる
    t.anisotropy = Math.min(8, maxAniso);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  // 材質（Blender で付けた名前ごとに、本物らしい質感にする）
  const paint = (map) => new THREE.MeshPhysicalMaterial({ map, color: 0xffffff, roughness: 0.32, metalness: 0.0, clearcoat: 0.35, clearcoatRoughness: 0.12, envMapIntensity: 0.32 });
  const M = {
    VanSide: paint(tex('van_side_o')),
    VanFront: paint(tex('van_front_o')),
    VanRear: paint(tex('van_rear_o')),
    Paint: paint(null),
    Under: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.85 }),
    UnderTex: new THREE.MeshStandardMaterial({ map: tex('van_under'), roughness: 0.8, metalness: 0.2 }),
    Plastic: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.6 }),
    Tire: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.92 }),
    WheelCap: new THREE.MeshStandardMaterial({ map: tex('van_wheel_o'), roughness: 0.35, metalness: 0.55 }),
    Steel: new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.3, metalness: 0.9 }),
    Chrome: new THREE.MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.1, metalness: 1 }),
    Black: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.5 }),
    BeaconLens: new THREE.MeshPhysicalMaterial({ color: 0xffa000, emissive: 0xff8a00, emissiveIntensity: 0.3, roughness: 0.15, transparent: true, opacity: 0.92, clearcoat: 1 }),
    CargoWall: new THREE.MeshStandardMaterial({ color: 0xc6c9ce, roughness: 0.75, side: THREE.DoubleSide }),
    CargoFloor: new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.85 }),
    Checker: new THREE.MeshStandardMaterial({ map: tex('tex_checker', { repeat: true }), color: 0xe6e9ef, roughness: 0.36, metalness: 0.85, side: THREE.DoubleSide }),
    DoorInner: new THREE.MeshStandardMaterial({ color: 0xb8bcc3, roughness: 0.7 }),
    LiftBlue: new THREE.MeshPhysicalMaterial({ color: 0x1650c8, roughness: 0.38, metalness: 0.3, clearcoat: 0.6 }),
    LiftDark: new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.45, metalness: 0.6 }),
    Rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.95 }),
    Yellow: new THREE.MeshStandardMaterial({ color: 0xffbf10, roughness: 0.5 }),
  };

  const root = new THREE.Group(); // 回転台
  scene.add(root);
  const car = new THREE.Group();
  root.add(car);
  let van = null, lift = null, hookGuides = null;
  const HOOKXZ = [[-2.2, 0.55], [-2.2, -0.55], [-0.08, 0.55], [-0.08, -0.55]]; // フックの位置（車の中の x, z）
  const hookMat = new THREE.MeshBasicMaterial({ color: 0xffc61a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const hookCur = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
  const nodes = {};
  const meshes = [];
  const parts = {};

  // 影（車の下の濃い影＋光の影）
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 6, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(0.6, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.15, W * 1.45), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004;
  root.add(blob);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);

  // 図面（CAD）の見た目
  const cadMat = new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x9ad6ff, transparent: true, opacity: 0.85 });
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.55, depthWrite: false });
  const cadLines = new THREE.Group(); cadLines.visible = false; car.add(cadLines);
  const grid = new THREE.GridHelper(14, 28, 0x4f86d9, 0x26467e);
  grid.material.transparent = true; grid.material.opacity = 0.55; grid.visible = false;
  scene.add(grid);

  // ---------- 状態 ----------
  const st = { focus: null, camK: 0, mode: null, opt: {}, yaw: 0.6, yawV: 0, camX: 0.75, camZ: 5.6, doorOpen: 0, doorTarget: 0, beaconOn: false, t: 0, driveT: -1, ghost: null, placed: new Set(), defect: null, w: 1, h: 1, shelfAmp: 0, hookPull: [0, 0, 0, 0], hookIdx: -1, press: 0, nudge: 0 };

  const gltf = new GLTFLoader();
  const load = (url) => new Promise((ok, ng) => gltf.load(url, ok, undefined, ng));
  const pathName = (o) => { let s = ''; for (let p = o; p; p = p.parent) s += '/' + p.name; return s; };
  const ready = Promise.all([load('models/van.glb'), load('models/lift.glb')]).then(([a, b]) => {
    van = a.scene; lift = b.scene;
    van.traverse((o) => {
      if (o.name) nodes[o.name] = o;
      if (o.isMesh) {
        const nm = o.material && o.material.name;
        if (M[nm]) o.material = M[nm];
        o.castShadow = true;
        o.receiveShadow = ['CargoWall', 'CargoFloor', 'Checker', 'Steel'].includes(nm);
        o.userData.mat = o.material;
        meshes.push(o);
      }
    });
    lift.traverse((o) => { if (o.isMesh) { if (M[o.material.name]) o.material = M[o.material.name]; o.castShadow = true; o.receiveShadow = true; } });
    car.add(van);
    scene.add(lift);
    parts.beacon = nodes.PartBeacon; parts.floor = nodes.PartFloor; parts.shelf = nodes.PartShelf; parts.hook = nodes.PartHook;
    // 回転灯の光
    const lamp = new THREE.PointLight(0xffa000, 0, 5); lamp.position.y = 0.15; parts.beacon.add(lamp); parts.beacon.userData.lamp = lamp;
    // 光っているのがはっきり分かる光の輪
    const gc = document.createElement('canvas'); gc.width = gc.height = 128;
    const gx = gc.getContext('2d'); const gg = gx.createRadialGradient(64, 64, 4, 64, 64, 64);
    gg.addColorStop(0, 'rgba(255,220,120,1)'); gg.addColorStop(0.25, 'rgba(255,160,0,.7)'); gg.addColorStop(1, 'rgba(255,120,0,0)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.position.y = 0.14; glow.scale.setScalar(0.9); parts.beacon.add(glow); parts.beacon.userData.glow = glow;
    // 図面の線（Blender の形の折れ目から作る）
    van.updateWorldMatrix(true, true);
    for (const m of meshes) {
      if (/Part|Shelf|Hook|Beacon/.test(pathName(m))) continue;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, m.name === 'Body' ? 9 : 28), lineMat);
      e.matrixAutoUpdate = false;
      e.matrix.copy(m.matrixWorld);
      cadLines.add(e);
    }
    Object.values(parts).forEach((p) => { p.visible = false; });
    for (let i = 0; i < 4; i++) if (nodes['Hook' + i]) nodes['Hook' + i].userData.y0 = nodes['Hook' + i].position.y;
    // ⑤のフック：「ここに付いているはず」の4か所を黄色い丸で示す（真上から見るときだけ）
    hookGuides = new THREE.Group();
    const gm = hookMat;
    for (const [x, z] of [[-2.2, 0.55], [-2.2, -0.55], [-0.08, 0.55], [-0.08, -0.55]]) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.135, 40), gm);
      r.rotation.x = -Math.PI / 2; r.position.set(x, CARGO.y0 + 0.03, z); hookGuides.add(r);
    }
    hookGuides.visible = false; car.add(hookGuides);
    if (st.mode) setMode(st.mode, st.opt);
    dirty = true;
  });

  // 取り付ける場所の目印（①）と点検の場所（④）、検査の場所（⑤）の、車の中での位置と向き
  const UP = VAN.underPx;
  const underAt = (px, py) => [px / UP[0] * L - L / 2, 0.25, (0.5 - py / UP[1]) * W];
  const anchors = {
    slot_roof: [[-1.75, H + 0.18, 0], [0, 1, 0]],
    slot_floor: [[-1.0, CARGO.y0 + 0.05, -0.1], [0, 1, 0]],
    slot_wall: [[-1.3, 1.25, CARGO.z - 0.05], [0, 0, 1]],
    slot_corner: [[-2.1, CARGO.y0 + 0.05, -0.55], [-1, 0.4, 0]],
    chk_beacon: [[-1.75, H + 0.22, 0], [0, 1, 0]],
    chk_floor: [[-0.9, CARGO.y0 + 0.05, -0.3], [-0.3, 1, 0]],
    fc_floor: [[-1.1, CARGO.y0, 0], [0, 1, 0]],
    fc_hook: [[-1.1, CARGO.y0, 0], [0, 1, 0]],
    fc_shelf: [[-1.3, 1.15, CARGO.z - 0.2], [-1, 0, 0]],
    fc_beacon: [[-1.75, H + 0.1, 0], [0, 1, 0]],
    chk_shelf: [[-1.3, 1.45, CARGO.z - 0.2], [-1, 0.2, 0]],
    chk_hook: [[-2.2, CARGO.y0 + 0.08, 0.55], [-1, 0.5, 0]],
    pt_tire: [[VAN.wheels[0].x, 0.32, W / 2 + 0.02], [0, 0, 1]],
    pt_brake: [[VAN.wheels[1].x, 0.32, W / 2 - 0.1], [0, -0.4, 1]],
    pt_oil: [underAt(1330, 240), [0, -1, 0]],
    pt_boot: [underAt(1150, 100), [0, -1, 0]], // エンジンの下の目印と重ならないよう、少し前輪側へ
    pt_muffler: [underAt(560, 410), [0, -1, 0]],
    pt_diag: [[0.9, 1.0, -W / 2 - 0.05], [0, 0, -1]],
  };

  function setCad(on) {
    for (const m of meshes) m.material = on ? cadMat : m.userData.mat;
    cadLines.visible = on; grid.visible = on;
    ground.visible = !on;
  }
  const partMat = (p, mat) => p.traverse((m) => { if (m.isMesh) m.material = mat || m.userData.mat; });

  function setMode(mode, opt = {}) {
    st.mode = mode; st.opt = opt;
    st.driveT = -1; car.position.set(0, 0, 0);
    st.yaw = mode === 'cad' ? 0.62 : mode === 'final' ? 1.32 : 0;
    st.yawV = 0; st.camX = 0.95; st.camZ = 5.8; st.focus = null; st.camK = 0;
    st.doorTarget = mode === 'final' ? 1 : 0;
    st.doorOpen = st.doorTarget;
    st.placed = new Set(opt.parts || []);
    st.ghost = null;
    st.beaconTested = false; st.beaconOn = false; st.hookPull = [0, 0, 0, 0]; st.hookIdx = -1; st.lastHook = 0; st.hkS = null; st.shelfAmp = 0; st.press = 0; st.nudge = 0;
    if (!van) return;
    setCad(mode === 'cad');
    lift.visible = mode === 'lift';
    blob.visible = mode === 'final';
    car.position.y = mode === 'lift' ? LIFT_H : 0;
    for (const [k, p] of Object.entries(parts)) { p.visible = st.placed.has(k); partMat(p); }
    setDefect(opt.defect || null);
    dirty = true;
  }
  // ①：手に持っている部品を、黄色く光る半とうめいで見せる
  function setGhost(id) {
    if (!van) return;
    if (st.ghost && parts[st.ghost]) { if (!st.placed.has(st.ghost)) parts[st.ghost].visible = false; partMat(parts[st.ghost]); }
    st.ghost = id;
    if (id && parts[id] && !st.placed.has(id)) { parts[id].visible = true; partMat(parts[id], ghostMat); }
    dirty = true;
  }
  function place(id) {
    if (!parts[id]) return;
    if (st.ghost === id) st.ghost = null;
    partMat(parts[id]);
    st.placed.add(id); parts[id].visible = true;
    parts[id].userData.pop = 0.35;
    dirty = true;
  }
  function showPart(id, on) { if (parts[id]) { parts[id].visible = on; if (on) st.placed.add(id); else st.placed.delete(id); dirty = true; } }
  // ⑤：直す所を見た目に出す（回転灯が光らない・フックが1つない・棚が1枚ななめ）
  function setDefect(id) {
    st.defect = id;
    if (st.mode === 'final' && !st.beaconTested) st.beaconOn = false; // スイッチを入れるまで消えている
    if (!van) return;
    if (nodes.Hook0) { nodes.Hook0.visible = true; nodes.Hook0.rotation.z = id === 'hook' ? 0.1 : 0; } // 後ろの左すみ：ボルトがゆるんで少し傾く
    if (nodes.ShelfMid) nodes.ShelfMid.rotation.z = id === 'shelf' ? 0.2 : 0;
    dirty = true;
  }
  function beacon(on) { st.beaconOn = on; st.beaconTested = true; dirty = true; }
  // ⑤ 手で確かめる：棚を揺する（強さ）・フックを引っぱる（何番目を、どれだけ）・床に体重をかける（0〜1）
  function shake(v) { st.shelfAmp = Math.min(1, st.shelfAmp + v); dirty = true; }
  function pullHook(i, k) { st.hookIdx = i; if (i >= 0) { st.hookPull[i] = k; st.lastHook = i; } dirty = true; }
  function press(k) { st.press = k; dirty = true; }
  function nudge(v = 1) { st.nudge = v; dirty = true; } // カメラを小さくゆらす（ガツン！）
  // 直る様子を見せる：傾いた棚がまっすぐに戻る・浮いたフックが沈む・回転灯が光る（約1秒）
  function repair() { st.repairFrom = st.defect; st.repairK = 0; st.defect = null; if (st.repairFrom === 'beacon') beacon(true); if (st.repairFrom === 'hook') { st.lastHook = 0; st.hookIdx = 0; } dirty = true; }
  // ⑤：確かめる部品を、いちばん分かりやすい向きから大きく見せる（null でもとにもどす）
  //   位置は車の中の座標（車がどちらを向いていても同じ見え方）。中の部品のときは車体を半とうめいにする
  //   top：真上から見下ろす（フック・床。4すみが全部見える）
  const FOCUS = {
    beacon: { look: [-1.75, 2.1, 0], cam: [-4.3, 2.9, 1.9], xray: false },
    floor: { look: [-1.05, 0.62, 0], top: true, xray: true },
    hook: { look: [-1.15, 0.66, 0], hookCam: true, xray: true }, // 引っぱっているフックへ、1つずつ寄る（床の真上からの見え方とは別）
    shelf: { look: [-1.3, 1.18, 0.55], side: true, xray: true },
  };
  const xrayMat = new THREE.MeshStandardMaterial({ color: 0xdfe8f5, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  let xrayOn = false;
  function setXray(on) {
    if (on === xrayOn || !van) return;
    xrayOn = on;
    for (const m of meshes) {
      if (/Part|Shelf|Hook|Beacon/.test(pathName(m))) continue;
      const keep = m.userData.mat === M.CargoFloor || m.userData.mat === M.Checker;
      m.material = on && !keep ? xrayMat : m.userData.mat;
      m.castShadow = !on;
    }
    dirty = true;
  }
  function focus(id) { st.focus = id; st.yawV = 0; dirty = true; }
  // ④：その点検の場所が見える向きへ、カメラを回す
  function faceAnchor(id) {
    const a = anchors[id]; if (!a) return;
    const [x, , z] = a[0], [nx, , nz] = a[1];
    st.camGoal = Math.atan2(x + nx * 3, z + nz * 3 + (Math.abs(nx) + Math.abs(nz) < 0.1 ? 2 : 0));
    dirty = true;
  }
  function startDrive() { st.driveT = 0; st.doorTarget = 0; }

  // ---------- 操作（ドラッグ）----------
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (st.mode === 'lift') {
      st.camGoal = null;
      st.camX -= dx * 0.008;
      st.camZ = Math.max(3.4, Math.min(6.8, st.camZ + dy * 0.01));
    } else if (st.driveT < 0 && !st.focus) { st.yaw += dx * 0.009; st.yawV = dx * 0.009; }
    dirty = true;
  });
  const up = () => { drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  // ---------- カメラ ----------
  function placeCamera() {
    const asp = st.w / st.h;
    const portrait = asp < 1;
    if (st.mode === 'lift') {
      // 整備士が車の下に立って見上げる目の高さ（約1.25m）から。車のまわりをぐるっと回れる
      camera.fov = portrait ? 62 : 50;
      const r = st.camZ * (portrait ? 1.22 : 0.8); // 縦長は少し引いて、目印の名前が画面からはみ出さないように
      camera.position.set(Math.sin(st.camX) * r, 1.25, Math.cos(st.camX) * r);
      camera.lookAt(0, LIFT_H + (portrait ? 0.05 : 0.15), 0);
    } else if (st.mode === 'cad') {
      camera.fov = portrait ? 40 : 30;
      const dist = portrait ? 9.4 / Math.max(0.5, asp * 1.25) : 8.2;
      camera.position.set(0, 3.2 + (portrait ? 1.1 : 0), Math.min(16, dist));
      camera.lookAt(0, portrait ? 0.75 : 1.0, 0); // 縦長は車を少し下に（上の依頼書にかくれないように）
    } else {
      // 完成検査：目の高さから（景色の絵の目の高さに合わせる）
      camera.fov = portrait ? 40 : 30;
      const dist = portrait ? 9.6 : 8.4; // 縦長は車を後ろから見るので、近くまで寄れる
      const base = new THREE.Vector3(0, portrait ? 2.4 : 2.2, dist), look = new THREE.Vector3(0, portrait ? 1.15 : 1.0, 0);
      const upv = new THREE.Vector3(0, 1, 0);
      if (st.camK > 0.001 && st.focus) {
        const F = FOCUS[st.focus];
        const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tanH = tanV * asp;
        const lk = new THREE.Vector3(...F.look);
        let cm, up = null;
        if (F.top) {
          // 真上から：縦長は車の前を画面の上に（床の長い方がたて）。荷室 2.5m×1.4m がおさまる高さ
          const along = portrait ? 2.9 : 1.7, across = portrait ? 1.7 : 2.9;
          const h = Math.max(along / 2 / tanV, across / 2 / tanH) * (portrait ? 1.08 : 1.5);
          if (portrait) lk.x -= 0.35; // 下の窓にかくれないよう、少し上に見せる
          else { lk.x -= 0.75; lk.z -= 0.15; } // 横長は右下の窓にかからないよう、左上に寄せる
          cm = new THREE.Vector3(lk.x - 0.001, lk.y + h, lk.z);
          up = portrait ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
        } else if (F.side) {
          // 反対がわの壁から真横に：棚の長さ 1.7m がおさまる距離
          const d = Math.max(0.95 / tanH, 0.9 / tanV) * 1.05;
          if (portrait) lk.y -= 0.35;
          cm = new THREE.Vector3(lk.x, lk.y + 0.25, lk.z - d);
        } else if (F.hookCam) {
          // フックの斜め後ろ上から、近くで（ゆるんで浮くのがよく見える）
          const HK = st.hkS || HOOKXZ[st.lastHook || 0];
          lk.set(HK[0], 0.66, HK[1]);
          cm = new THREE.Vector3(HK[0] - 1.15, 1.6, HK[1] * 0.2);
        } else {
          cm = new THREE.Vector3(...F.cam);
          if (portrait) { lk.y -= 0.3; cm.multiplyScalar(1.15); }
        }
        car.updateWorldMatrix(true, false);
        car.localToWorld(cm); car.localToWorld(lk);
        if (F.hookCam) {
          // 下のシート（縦長）・右下のシート（横長）にかからない所に見せる：カメラごと少しずらす
          const dir = lk.clone().sub(cm), d = dir.length(); dir.normalize();
          const right = dir.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), upc = right.clone().cross(dir).normalize();
          const sh = right.multiplyScalar((portrait ? 0 : 0.3) * d).add(upc.multiplyScalar((portrait ? -0.13 : 0.02) * d));
          cm.add(sh); lk.add(sh);
        }
        base.lerp(cm, st.camK); look.lerp(lk, st.camK);
        if (up) { up.applyQuaternion(root.quaternion); upv.lerp(up, st.camK).normalize(); }
      }
      camera.up.copy(upv);
      camera.position.copy(base);
      if (st.press > 0) camera.position.y -= st.press * 0.12; // 体重をかけると、目線が少し下がる
      if (st.nudge > 0) { camera.position.x += (Math.random() - 0.5) * st.nudge * 0.08; camera.position.y += (Math.random() - 0.5) * st.nudge * 0.06; }
      camera.lookAt(look);
    }
    camera.aspect = asp;
    camera.updateProjectionMatrix();
  }
  function resize(w, h) { st.w = Math.max(1, w); st.h = Math.max(1, h); renderer.setSize(st.w, st.h, false); dirty = true; }

  const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), c3 = new THREE.Vector3();
  function screen(id) {
    const a = anchors[id];
    if (!a) return null;
    car.updateWorldMatrix(true, false);
    v3.set(...a[0]); car.localToWorld(v3);
    n3.set(...a[1]).normalize().applyQuaternion(root.quaternion);
    c3.copy(camera.position).sub(v3).normalize();
    const facing = n3.dot(c3) > -0.05;
    const p = v3.clone().project(camera);
    const inView = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
    return { x: (p.x + 1) / 2 * st.w, y: (1 - p.y) / 2 * st.h, visible: facing && inView };
  }

  function render(dt) {
    st.t += dt;
    let moving = false;
    if (!drag && Math.abs(st.yawV) > 0.0005 && st.driveT < 0) { st.yaw += st.yawV; st.yawV *= 0.9; moving = true; }
    if (st.mode === 'final' && st.driveT >= 0) {
      st.driveT += dt;
      st.yaw += (-0.5 - st.yaw) * Math.min(1, dt * 4);
      if (st.driveT > 1.0) car.position.x += (st.driveT - 1.0) * dt * 9;
      for (const k of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) if (nodes[k]) nodes[k].rotation.z -= dt * (st.driveT > 1 ? 14 : 0);
      moving = true;
    }
    if (st.mode === 'final' && st.driveT < 0) {
      const k = st.focus ? 1 : 0;
      if (Math.abs(st.camK - k) > 0.001) { st.camK += (k - st.camK) * Math.min(1, dt * 4); moving = true; } else st.camK = k;
      const xr = !!(st.focus && FOCUS[st.focus].xray && st.camK > 0.35);
      setXray(xr);
      const topView = xr && FOCUS[st.focus].top;
      if (parts.beacon) parts.beacon.visible = st.placed.has('beacon') && !topView;
      if (parts.shelf) parts.shelf.visible = st.placed.has('shelf') && !topView && !(xr && st.focus === 'hook'); // フックを見るときは棚をかくす（フックにかぶるので）
      if (hookGuides) {
        hookGuides.visible = xr && st.focus === 'hook';
        if (hookGuides.visible) { hookGuides.children.forEach((r, i) => { const cur = i === st.hookIdx; r.material = cur ? hookCur : hookMat; r.scale.setScalar(cur ? 1.25 + 0.1 * Math.sin(st.t * 8) : 1); }); hookMat.opacity = 0.45 + 0.3 * Math.sin(st.t * 5); moving = true; }
      }
      // 棚を揺する：ゆるんでいると大きくガタガタ、しっかりしているとほんの少し
      if (parts.shelf) {
        const loose = st.defect === 'shelf';
        if (st.shelfAmp > 0.001) { st.shelfAmp *= Math.pow(0.02, dt); moving = true; } else st.shelfAmp = 0;
        const a = st.shelfAmp * (loose ? 0.09 : 0.006);
        parts.shelf.rotation.x = Math.sin(st.t * 38) * a;
        parts.shelf.position.y = loose ? Math.abs(Math.sin(st.t * 38)) * st.shelfAmp * 0.02 : 0;
        if (nodes.ShelfMid && loose) nodes.ShelfMid.rotation.z = 0.2 + Math.sin(st.t * 31) * st.shelfAmp * 0.12;
        else if (nodes.ShelfMid && !st.repairFrom) nodes.ShelfMid.rotation.z = 0;
      }
      // フックを引っぱる：ゆるんだフックは大きく浮いて傾く
      for (let i = 0; i < 4; i++) {
        const hk = nodes['Hook' + i]; if (!hk || hk.userData.y0 == null) continue;
        const loose = st.defect === 'hook' && i === 0;
        const k = st.hookPull[i];
        if (st.repairFrom === 'hook' && i === 0) continue; // 直っている途中
        hk.position.y = hk.userData.y0 + k * (loose ? 0.09 : 0.004);
        if (loose) hk.rotation.z = 0.1 + k * 0.35 + (k > 0.3 ? Math.sin(st.t * 40) * 0.03 * k : 0);
        else if (i === 0) hk.rotation.z = 0;
        if (k > 0) moving = true;
      }
      if (st.nudge > 0) { st.nudge = Math.max(0, st.nudge - dt * 4); moving = true; }
      if (st.repairFrom && st.repairK < 1) {
        st.repairK = Math.min(1, st.repairK + dt / 1.0); moving = true;
        const e = st.repairK, back = 1 - (1 - Math.pow(1 - e, 3)) + Math.sin(e * Math.PI * 3) * (1 - e) * 0.15; // 少し行きすぎて戻る
        if (st.repairFrom === 'shelf' && nodes.ShelfMid) nodes.ShelfMid.rotation.z = 0.2 * back;
        if (st.repairFrom === 'hook' && nodes.Hook0) { nodes.Hook0.rotation.z = 0.1 * back + st.hookPull[0] * 0.35 * back; nodes.Hook0.position.y = nodes.Hook0.userData.y0 + 0.09 * st.hookPull[0] * Math.max(0, back); }
        if (e >= 1) { st.hookPull[0] = 0; st.repairFrom = null; }
      }
      { const tg = HOOKXZ[st.lastHook || 0]; if (!st.hkS) st.hkS = [...tg]; const k = Math.min(1, dt * 4); const dx = tg[0] - st.hkS[0], dz = tg[1] - st.hkS[1]; if (Math.abs(dx) + Math.abs(dz) > 0.002) { st.hkS[0] += dx * k; st.hkS[1] += dz * k; moving = true; } } // 次のフックへ、カメラがすっと移る
    } else setXray(false);
    if (st.mode === 'lift' && st.camGoal != null && !drag) {
      let d = st.camGoal - st.camX; d = Math.atan2(Math.sin(d), Math.cos(d)); // 近いほうへ回る
      if (Math.abs(d) > 0.002) { st.camX += d * Math.min(1, dt * 4); moving = true; } else st.camGoal = null;
    }
    root.rotation.y = st.yaw;
    if (Math.abs(st.doorOpen - st.doorTarget) > 0.001) { st.doorOpen += (st.doorTarget - st.doorOpen) * Math.min(1, dt * 5); moving = true; }
    if (nodes.DoorL) { nodes.DoorL.rotation.y = st.doorOpen * 1.72; nodes.DoorR.rotation.y = -st.doorOpen * 1.72; } // 約100度（タイトルの絵と同じ開き方）
    // 回転灯
    if (parts.beacon) {
      const lens = M.BeaconLens, lamp = parts.beacon.userData.lamp;
      if (st.beaconOn && parts.beacon.visible) {
        const f = 0.5 + 0.5 * Math.sin(st.t * 9);
        lens.emissiveIntensity = 0.8 + f * 3.2; lamp.intensity = 0.5 + f * 3; moving = true;
        const gl = parts.beacon.userData.glow; if (gl) { gl.visible = true; gl.scale.setScalar(0.6 + f * 0.7); gl.material.opacity = 0.5 + f * 0.5; }
      } else { lens.emissiveIntensity = 0.12; lamp.intensity = 0; if (parts.beacon.userData.glow) parts.beacon.userData.glow.visible = false; }
    }
    for (const p of Object.values(parts)) {
      if (p && p.userData.pop > 0) { p.userData.pop = Math.max(0, p.userData.pop - dt); p.scale.setScalar(1 + Math.sin(p.userData.pop / 0.35 * Math.PI) * 0.1); moving = true; }
    }
    if (st.ghost) { ghostMat.opacity = 0.35 + 0.25 * Math.sin(st.t * 6); moving = true; }
    placeCamera();
    if (moving || dirty || drag) { renderer.render(scene, camera); dirty = false; }
  }

  return {
    ready, focus, faceAnchor, setMode, setGhost, place, showPart, setDefect, beacon, shake, pullHook, press, nudge, repair, startDrive, resize, render, screen,
    get state() { return st; },
    get nodes() { return nodes; }, // テスト用
    // テスト用：部品が画面でしめる四角（px）。直す所が見えるほど大きく映っているか
    partBox(id) {
      const p = id === 'hook' ? (nodes.Hook0 || parts.hook) : parts[id];
      if (!p) return null;
      const box = new THREE.Box3().setFromObject(p); const pts = [];
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).project(camera));
      const xs = pts.map((v) => (v.x + 1) / 2 * st.w), ys = pts.map((v) => (1 - v.y) / 2 * st.h);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    },
    debug: () => ({ mode: st.mode, yaw: +st.yaw.toFixed(2), placed: [...st.placed], doorOpen: +st.doorOpen.toFixed(2), driveT: st.driveT, carX: +car.position.x.toFixed(2), loaded: !!van }),
    canvas,
  };
}
