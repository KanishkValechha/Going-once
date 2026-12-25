import * as THREE from 'three';
import { G, ONE, ONE_BOX } from '@/components/brand/paths';
import { TEAMS, clamp, ease, lerp, money, span } from '@/components/landing/kit';

/** Where the page has scrolled to: `u` through stop `at`, then `leg` of the way to the next one. */
export type Spot = { at: number; u: number; leg: number };

export const STOPS = 5;
/** The order the sports are played in. The last stop is whatever the visitor types. */
export const GAMES = ['cricket', 'football', 'basketball', 'custom'] as const;
export type Game = (typeof GAMES)[number];
/** Each sport's share of the scroll: the court is drawn, the ball is played, then it rests on the result. */
const DRAWN = 0.26;
const PLAYED = 0.7;
const played = (f: number) => clamp((f - DRAWN) / (PLAYED - DRAWN));
/** Which sport is on at `u`, and how far through it we are. */
export function gameAt(u: number) {
  const index = Math.min(GAMES.length - 1, Math.floor(u * GAMES.length));
  return { index, f: u * GAMES.length - index };
}
/** What goes on the court until the visitor types their own: a new one with each bounce. */
export const EXAMPLES = [
  { name: 'Pickleball', rule: 'Sets to 11' },
  { name: 'Box cricket', rule: 'Six overs a side' },
  { name: 'Table tennis', rule: 'Best of five sets' },
];
/** For people who ask for less motion: the same stops as a handful of still pictures. */
export function pose({ at, u, leg }: Spot): Spot {
  const stop = leg < 0.5 ? at : at + 1;
  const now = leg > 0 ? (leg < 0.5 ? 1 : 0) : u;
  if (stop === 2) return { at: 2, u: (gameAt(now).index + 0.8) / GAMES.length, leg: 0 };
  return { at: stop, u: stop === 0 ? 0 : 1, leg: 0 };
}
/** Where a sport comes to rest if the page stops while its court is still being drawn, or is already leaving. */
export function restingU(u: number) {
  const { index, f } = gameAt(u);
  const last = index === GAMES.length - 1;
  return (index + clamp(f, index > 0 ? DRAWN : 0, last ? 1 : 0.86)) / GAMES.length;
}
/** How much of the play is done when the ball scores. */
const SCORES: Record<Game, number> = {
  cricket: 0.82,
  football: 0.9,
  basketball: 0.76,
  custom: 2,
};
export const hasScored = (u: number) => {
  const { index, f } = gameAt(u);
  return played(f) >= SCORES[GAMES[index]];
};
export const BIDS = [
  { team: 1, bid: 400 },
  { team: 2, bid: 700 },
  { team: 0, bid: 1250 },
];
const LAST_BID = BIDS.length - 1;
/** When each bid lands, then "once", "twice" and "sold", as a share of the auction's scroll. */
export const BEATS = [0, 0.22, 0.44, 0.58, 0.71, 0.84];
const SOLD = BEATS.length - 1;
export const beatAt = (u: number) => BEATS.findLastIndex((b) => u >= b);
/** When the ball lands on the 4, and on the 6 that wins it. */
export const FINAL_BEATS = [0, 0.32, 0.64];
/** How long the hop to the next bid takes, and the bounce for each call after the last one. */
const HOP = 0.14;
const BOUNCE = 0.1;
/** The hop to the next key, and the six that ends on top of the big screen. */
const TAP = 0.18;
const SIX = 0.24;
/** Where the page goes to play each step of the auction and the final, with the ball at rest. */
export const BID_STEPS = BEATS.map((b, i) => b + (i > LAST_BID ? BOUNCE + 0.01 : 0.03));
export const FINAL_STEPS = [0.03, 0.36, 0.92];
/** Out of a hop to `next`: back to where it began, or just past where it lands, whichever is nearer. */
const outOf = (u: number, next: number, hop: number) => {
  if (u <= next - hop) return u;
  // Just past it, so rounding can't leave the words a step behind the ball.
  return u < next - hop / 2 ? next - hop : next + 0.005;
};
/** Where the auction comes to rest if the page stops while the ball is in the air. */
export function restingBid(u: number) {
  const beat = beatAt(u);
  if (beat > LAST_BID) return Math.max(u, BEATS[beat] + BOUNCE);
  return beat === LAST_BID ? u : outOf(u, BEATS[beat + 1], HOP);
}
/** The same for the final. Once the six is hit it always comes down. */
export function restingFinal(u: number) {
  const beat = FINAL_BEATS.findLastIndex((b) => u >= b);
  const to = beat === 2 ? u : outOf(u, FINAL_BEATS[beat + 1], TAP);
  return to < FINAL_BEATS[2] ? to : Math.max(to, FINAL_BEATS[2] + SIX);
}

const COURT = '#0f4cd6';
const COURT_LINE = '#1f5ae0';
const SHADE = '#0a349b';
const INK = '#0a1b3d';
const BALL = '#ddf247';
const GAP = 70;
const LINE = 0.3;
/** Seconds until the last piece of paper is down. */
const PARTY = 4.5;
const LONG_AGO = 99;
/** The ball is a little smaller on the phone, so it sits on one key. */
const FINAL_BALL = 0.8;

type V3 = [number, number, number];
/** `back` steps the camera away, for scenes too wide to fit. `tall` is a scene's height as a share of its width. */
type View = { from: V3; look: V3; back?: number; tall: number };
/** The part of a tall screen the scene has to itself: under the logo and above the words, in pixels. */
export type Room = { top: number; bottom: number };

export function createScene(
  canvas: HTMLCanvasElement,
  { display: fontFamily, body }: { display: string; body: string },
  code: boolean[][],
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(COURT);
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COURT, 45, 120);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);

  const sun = new THREE.DirectionalLight('#fff', 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -26;
  sun.shadow.camera.right = sun.shadow.camera.top = 26;
  sun.shadow.camera.far = 90;
  scene.add(sun, sun.target);

  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  const flat = (color: string, extra: THREE.MeshBasicMaterialParameters = {}) =>
    keep(new THREE.MeshBasicMaterial({ color, ...extra }));
  const white = flat('#fff');
  // Paint lies on a floor that never writes depth, so the two can't flicker.
  const paintwork = flat('#fff', { depthWrite: false });
  const unit = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const strip = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0));

  /* ---------- the floor ---------- */
  const floor = new THREE.Mesh(unit, flat(COURT, { depthWrite: false }));
  floor.renderOrder = -10;
  floor.scale.set(600, 1, 900);
  floor.position.z = -150;
  const shade = keep(new THREE.ShadowMaterial({ color: SHADE, opacity: 0.8 }));
  const lidShade = keep(new THREE.ShadowMaterial({ color: INK, opacity: 0.32 }));
  const shadows = new THREE.Mesh(unit, shade);
  shadows.scale.copy(floor.scale);
  shadows.position.set(0, 0.03, -150);
  shadows.receiveShadow = true;
  shadows.renderOrder = 5;
  scene.add(floor, shadows);

  /** A painted line that can be drawn on from one end. */
  function line(x1: number, z1: number, x2: number, z2: number, w = LINE) {
    const m = new THREE.Mesh(strip, paintwork);
    m.renderOrder = -5;
    const len = Math.hypot(x2 - x1, z2 - z1) + w;
    m.position.set(x1 - ((x2 - x1) / len) * (w / 2), 0.015, z1 - ((z2 - z1) / len) * (w / 2));
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.scale.set(len, 1, w);
    m.userData.grow = (g: number) => {
      m.scale.x = Math.max(0.0001, len * g);
      // Any shorter and it reads as a stray dot.
      m.visible = len * g > w * 2;
    };
    return m;
  }
  function arc(cx: number, cz: number, r: number, from = 0, sweep = Math.PI * 2, w = LINE) {
    const steps = 96;
    const geo = keep(new THREE.RingGeometry(r - w / 2, r + w / 2, steps, 1, from, sweep).rotateX(-Math.PI / 2));
    const m = new THREE.Mesh(geo, paintwork);
    m.renderOrder = -5;
    m.position.set(cx, 0.016, cz);
    m.userData.grow = (g: number) => {
      geo.setDrawRange(0, Math.round(steps * g) * 6);
      m.visible = r * sweep * g > w * 2;
    };
    return m;
  }
  const rect = (x: number, z: number) => [
    line(-x, -z, x, -z),
    line(x, -z, x, z),
    line(x, z, -x, z),
    line(-x, z, -x, -z),
  ];

  // Two sidelines run the whole way, with dashes between the stops. All of it shows only while the ball
  // is travelling, so nothing is painted under the words.
  const end = -(STOPS - 1) * GAP - 40;
  const trail = flat('#fff', { depthWrite: false, transparent: true });
  const sidelines = [line(-15.5, 60, -15.5, end, 0.36), line(15.5, 60, 15.5, end, 0.36)];
  sidelines.forEach((l) => (l.material = trail));
  scene.add(...sidelines);
  const dashes = Array.from({ length: STOPS - 1 }, (_, i) =>
    Array.from({ length: 7 }, (_, k) => line(0, -20 - k * 5 - i * GAP, 0, -22.4 - k * 5 - i * GAP, 0.36)),
  );
  // The two in the middle have the draw instead.
  scene.add(...dashes[0], ...dashes[STOPS - 2]);
  // The line a long jump follows, over the courts it leaves out.
  const route = Array.from({ length: Math.ceil(((STOPS - 1) * GAP) / 5) }, (_, k) =>
    line(0, -k * 5, 0, -2.4 - k * 5, 0.36),
  );
  route.forEach((d) => (d.material = trail));
  scene.add(...route);

  /* ---------- words painted on the floor and on boxes ---------- */
  function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    const c = el.getContext('2d')!;
    c.textBaseline = 'alphabetic';
    draw(c, w, h);
    const t = keep(new THREE.CanvasTexture(el));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  function type(
    c: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    max: number,
    stretch = '',
  ) {
    let px = size;
    do {
      c.font = `900 ${stretch} ${px}px ${fontFamily}`;
      px -= 2;
    } while (c.measureText(text).width > max && px > 10);
    c.fillText(text, x, y);
  }
  const floorText = (text: string, color: string, stretch = '') =>
    paint(1024, 384, (c, w, h) => {
      c.fillStyle = color;
      c.textAlign = 'center';
      type(c, text, w / 2, h * 0.84, 360, w - 20, stretch);
    });
  function decal(w: number, d: number, map: THREE.Texture) {
    const m = new THREE.Mesh(unit, keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })));
    m.scale.set(w, 1, d);
    m.position.y = 0.02;
    return m;
  }

  /** Sets a team name in the text face. A long name is set smaller, not squeezed. */
  function fit(c: CanvasRenderingContext2D, name: string, size: number, max: number) {
    c.font = `900 ${size}px ${body}`;
    c.font = `900 ${Math.min(size, Math.floor((size * max) / c.measureText(name).width))}px ${body}`;
  }

  /* ---------- the ball ---------- */
  const ballMaterial = keep(
    new THREE.ShaderMaterial({
      uniforms: { base: { value: new THREE.Color(BALL) }, dark: { value: new THREE.Color('#b3c929') } },
      vertexShader: `varying vec3 vObj; varying vec3 vWorld;
        void main(){ vObj = normalize(position); vWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 base; uniform vec3 dark; varying vec3 vObj; varying vec3 vWorld;
        void main(){
          float lit = dot(normalize(vWorld), normalize(vec3(-0.42, 0.8, 0.42)));
          float edge = fwidth(lit) + 0.004;
          vec3 c = mix(dark, base, smoothstep(-0.02 - edge, -0.02 + edge, lit));
          float f = vObj.x * vObj.x - vObj.y * vObj.y - 0.62 * vObj.z;
          float g = length(vec3(2.0 * vObj.x, -2.0 * vObj.y, -0.62));
          float d = abs(f) / g;
          float aa = fwidth(d);
          c = mix(vec3(1.0), c, smoothstep(0.045 - aa, 0.045 + aa, d));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const ball = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 64, 48)), ballMaterial);
  ball.castShadow = true;
  const squash = new THREE.Group();
  squash.add(ball);
  scene.add(squash);

  /* ---------- boxes, shaded flat so they sit with the painted floor ---------- */
  const cube = keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  function box(color: string, front?: THREE.Texture, top?: THREE.Texture) {
    const mix = (k: number) => flat(`#${new THREE.Color(color).lerp(new THREE.Color(INK), k).getHexString()}`);
    const side = mix(0.34);
    const face = front ? keep(new THREE.MeshBasicMaterial({ map: front })) : mix(0.16);
    const lid = top ? keep(new THREE.MeshBasicMaterial({ map: top })) : flat(color);
    const m = new THREE.Mesh(cube, [side, side, lid, side, face, side]);
    m.castShadow = true;
    const catcher = new THREE.Mesh(unit, lidShade);
    catcher.position.y = 1.004;
    catcher.renderOrder = 6;
    catcher.receiveShadow = true;
    m.add(catcher);
    return m;
  }

  /* ---------- the draw, painted along the way to the semifinal and again on the way to the final ---------- */
  const DRAW = { w: 22, d: 30 };
  const [royals, hawks, strikers] = TEAMS;
  const draws = [false, true].map((decided) => {
    const map = paint(1100, 1500, (c, w) => {
      const chip = (t: (typeof TEAMS)[number] | null, x: number, y: number, out = false) => {
        c.textAlign = 'center';
        if (t) {
          // A team that is out keeps its name, but not its colour.
          c.fillStyle = out ? '#0a349b' : t.bg;
          c.fillRect(x, y, 490, 230);
          c.fillStyle = out ? '#a9c0f5' : t.fg;
          type(c, t.short.toUpperCase(), x + 245, y + 176, 180, 440, 'condensed');
        } else {
          c.strokeStyle = '#fff';
          c.lineWidth = 12;
          c.setLineDash([36, 26]);
          c.strokeRect(x + 6, y + 6, 478, 218);
          c.setLineDash([]);
          c.fillStyle = '#fff';
          type(c, '?', x + 245, y + 190, 210, 440);
        }
      };
      const stamp = (text: string, y: number) => {
        c.fillStyle = '#fff';
        c.textAlign = 'center';
        type(c, text, w / 2, y, 130, w - 40, 'semi-expanded');
      };
      // Far away is up, so the bracket runs the way the ball is going.
      stamp('FINAL', 130);
      chip(hawks, 20, 190);
      chip(decided ? royals : null, 590, 190);
      c.strokeStyle = '#fff';
      c.lineWidth = 16;
      c.beginPath();
      c.moveTo(265, 1080);
      c.lineTo(265, 760);
      c.lineTo(835, 760);
      c.moveTo(835, 1080);
      c.lineTo(835, 440);
      c.stroke();
      chip(strikers, 20, 1080, decided);
      chip(royals, 590, 1080);
      stamp('SEMIFINAL', 1450);
    });
    const m = decal(DRAW.w, DRAW.d, map);
    m.renderOrder = -4;
    m.position.z = -(decided ? 2.5 : 1.5) * GAP;
    scene.add(m);
    return m;
  });

  const stops = Array.from({ length: STOPS }, (_, i) => {
    const g = new THREE.Group();
    g.position.z = -i * GAP;
    scene.add(g);
    return g;
  });

  /* ---------- 0: the logo in the centre circle ---------- */
  {
    const mark = paint(1024, 1024, (c) => {
      c.scale(1024 / 100, 1024 / 100);
      c.fillStyle = COURT_LINE;
      c.fill(new Path2D(G));
      c.fill(new Path2D(ONE));
    });
    const m = decal(17, 17, mark);
    stops[0].add(m, arc(0, 0, 10, 0, Math.PI * 2, 0.36), line(-15.5, 0, -10, 0, 0.36), line(10, 0, 15.5, 0, 0.36));
  }

  /* ---------- 1: the auction ---------- */
  const SLAB = { w: 5.8, d: 7.6 };
  const slabAt = (i: number): V3 => [(i - 1) * 6.35, 0, -0.9];
  const lid = (t: (typeof TEAMS)[number], bare: boolean) =>
    paint(696, 912, (c, w, h) => {
      c.fillStyle = t.bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = t.fg;
      c.textAlign = 'left';
      // The ball lands on the empty half above the letters.
      if (bare) type(c, t.code, 40, 840, 520, w - 80, 'condensed');
      else {
        type(c, t.code, 40, 690, 330, w - 76, 'semi-condensed');
        fit(c, t.short, 152, w - 84);
        c.fillText(t.short, 42, 846);
      }
    });
  const lids = TEAMS.map((t) => lid(t, false));
  // Where the names would be too small to read, only the letters, and larger. Only painted if a window needs them.
  let bareLids: typeof lids | null = null;
  const slabs = TEAMS.map((t, i) => {
    const m = box(t.bg, undefined, lids[i]);
    m.position.set(...slabAt(i));
    m.scale.set(SLAB.w, 1, SLAB.d);
    stops[1].add(m);
    return m;
  });
  const prices = BIDS.map((b) => floorText(money(b.bid), BALL, 'condensed'));
  // Once a player is sold the stamp is the yellow thing, and the price turns white.
  prices.push(floorText(money(BIDS[BIDS.length - 1].bid), '#fff', 'condensed'));
  const calls = ['CURRENT BID', 'GOING ONCE', 'GOING TWICE', 'SOLD'].map((t) =>
    paint(1024, 160, (c, w, h) => {
      c.fillStyle = t === 'SOLD' ? BALL : '#fff';
      c.textAlign = 'center';
      type(c, t, w / 2, h * 0.78, 130, w - 40, 'semi-expanded');
    }),
  );
  const price = decal(16.5, 6.2, prices[0]);
  price.position.z = 6.7;
  const call = decal(18.5, 2.9, calls[0]);
  call.position.z = 11.3;
  stops[1].add(price, call);

  /* ---------- 2: every sport on one court ---------- */
  const mesh = paint(512, 256, (c, w, h) => {
    c.strokeStyle = 'rgba(255,255,255,.75)';
    c.lineWidth = 3;
    for (let x = 0; x <= w; x += 32) c.strokeRect(x, -5, 0.1, h + 10);
    for (let y = 0; y <= h; y += 32) c.strokeRect(-5, y, w + 10, 0.1);
  });
  const net = (w: number, h: number) => {
    const m = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)),
      keep(new THREE.MeshBasicMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, depthWrite: false })),
    );
    return m;
  };
  const rod = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = white) => {
    const r = new THREE.Mesh(cube, m);
    r.scale.set(w, h, d);
    r.position.set(x, y, z);
    r.castShadow = true;
    return r;
  };
  const stumps = (x: number) =>
    [-0.62, 0, 0.62].map((z) => rod(0.2, 2.8, 0.2, x, 0, z)).concat(rod(0.22, 0.18, 1.6, x, 2.8, 0));

  const goalNet = net(6.6, 3.6);
  goalNet.rotation.y = Math.PI / 2;
  goalNet.position.set(14.2, 0, 0);
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.15, 0.13, 12, 48).rotateX(Math.PI / 2)), white);
  ring.position.set(9.6, 5.4, 0);
  ring.castShadow = true;
  const board = rod(0.2, 3, 4.6, 11.1, 4.9, 0);
  const target = rod(0.05, 1.3, 1.7, 10.98, 5.4, 0, flat(COURT));
  target.castShadow = false;
  const WICKET = 5.3;
  const farStumps = stumps(WICKET);
  /** The pitch runs away from the camera at an angle, so the three stumps at each end stand apart. */
  const PITCH = 0.75;

  // A plus sign for the ball to land on, and the visitor's own sport painted in front of it.
  const PLUS = 1.1;
  const plusSide = flat('#a9c0f5');
  const plusFront = flat('#d3dffb');
  const plus = [
    [5.4, 1.7],
    [1.7, 5.4],
  ].map(([w, d]) => {
    const m = new THREE.Mesh(cube, [plusSide, plusSide, white, plusSide, plusFront, plusSide]);
    m.scale.set(w, PLUS, d);
    m.position.set(0, 0, -2.9);
    m.castShadow = true;
    return m;
  });
  const NAME = { w: 1536, h: 576 };
  const nameBoard = document.createElement('canvas');
  nameBoard.width = NAME.w;
  nameBoard.height = NAME.h;
  const nameMap = keep(new THREE.CanvasTexture(nameBoard));
  nameMap.colorSpace = THREE.SRGBColorSpace;
  nameMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const nameDecal = decal(22, 8.25, nameMap);
  nameDecal.position.z = 4.6;
  stops[2].add(nameDecal);
  /** What the visitor typed. Empty until they do. */
  let typed = '';
  let written = '';
  function write(name: string, rule: string) {
    if (written === name + rule) return;
    written = name + rule;
    const c = nameBoard.getContext('2d')!;
    c.clearRect(0, 0, NAME.w, NAME.h);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    // Capitals, like every other floor stamp. The display face's C, S, U and W look the same in both cases.
    type(c, name.toUpperCase(), NAME.w / 2, 310, 330, NAME.w - 24, name.length > 9 ? 'condensed' : '');
    c.fillStyle = '#c5d7fb';
    type(c, rule.toUpperCase(), NAME.w / 2, 480, 130, NAME.w - 24, 'semi-expanded');
    nameMap.needsUpdate = true;
  }

  type Court = { lines: THREE.Mesh[]; props: THREE.Object3D[]; turn?: number };
  const courts: Record<Game, Court> = {
    cricket: {
      lines: [
        arc(0, 0, 11.6),
        ...Array.from({ length: 14 }, (_, i) => arc(0, 0, 8.4, (i * Math.PI) / 7, 0.26)),
        ...rect(6.3, 1.6),
        line(-4.2, -2.3, -4.2, 2.3),
        line(4.2, -2.3, 4.2, 2.3),
      ],
      props: [...stumps(-WICKET), ...farStumps],
      turn: PITCH,
    },
    football: {
      lines: [
        ...rect(12, 8),
        line(0, -8, 0, 8),
        arc(0, 0, 3.4),
        line(12, -5.6, 5.6, -5.6),
        line(5.6, -5.6, 5.6, 5.6),
        line(5.6, 5.6, 12, 5.6),
        line(12, -3.4, 9.6, -3.4),
        line(9.6, -3.4, 9.6, 3.4),
        line(9.6, 3.4, 12, 3.4),
        arc(8, 0, 3.4, Math.PI * 0.75, Math.PI * 0.5),
      ],
      props: [rod(0.3, 3.8, 0.3, 12, 0, -3.3), rod(0.3, 3.8, 0.3, 12, 0, 3.3), rod(0.3, 0.3, 6.9, 12, 3.6, 0), goalNet],
    },
    basketball: {
      lines: [
        ...rect(12, 7),
        line(0, -7, 0, 7),
        arc(0, 0, 2.4),
        line(12, -2.3, 5.4, -2.3),
        line(5.4, -2.3, 5.4, 2.3),
        line(5.4, 2.3, 12, 2.3),
        arc(5.4, 0, 2.3, Math.PI / 2, Math.PI),
        line(12, -6, 9.6, -6),
        arc(9.6, 0, 6, Math.PI / 2, Math.PI),
        line(9.6, 6, 12, 6),
      ],
      props: [rod(0.36, 5.6, 0.36, 12.6, 0, 0), rod(1.6, 0.26, 0.26, 11.1, 5.4, 0), board, target, ring],
    },
    custom: { lines: rect(12, 8.4), props: plus },
  };
  const games = GAMES.map((name) => courts[name]);

  const propGroups = games.map((g) => {
    const group = new THREE.Group();
    if (g.props.length) group.add(...g.props);
    const floor = new THREE.Group().add(...g.lines);
    group.rotation.y = floor.rotation.y = g.turn ?? 0;
    stops[2].add(group, floor);
    return group;
  });

  /* ---------- 3: the final, on a phone and on the big screen ---------- */
  // Both come up through the floor, so anything under it is cut away.
  const ground = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
  const RED = '#e0261b';
  /** A team's bib, as the app draws it. */
  function bib(c: CanvasRenderingContext2D, t: (typeof TEAMS)[number], x: number, y: number, size: number) {
    c.fillStyle = t.bg;
    c.beginPath();
    c.roundRect(x, y, size, size, size * 0.18);
    c.fill();
    c.fillStyle = t.fg;
    c.textAlign = 'center';
    c.font = `800 condensed ${size * 0.6}px ${fontFamily}`;
    c.fillText(t.code, x + size / 2, y + size * 0.72);
  }
  const [batting, bowling] = TEAMS;
  /** The chase as the app words it: before the 4, after it, and after the 6. `key` is the one just tapped. */
  const CHASE = [
    { score: '88/5', need: 'Need 10 from 4 balls', key: '' },
    { score: '92/5', need: 'Need 6 from 3 balls', key: '4' },
    { score: '98/5', need: 'Royals win by 5 wickets', key: '6' },
  ];

  const SCREEN = { w: 19, h: 10.7, z: -7.4 };
  const live = CHASE.map(({ score, need }, step) =>
    paint(1600, 900, (c, w, h) => {
      c.fillStyle = INK;
      c.fillRect(0, 0, w, h);
      c.fillStyle = COURT;
      c.fillRect(22, 22, w - 44, h - 44);
      c.fillStyle = '#fff';
      if (step === 2) {
        // The same banner the app puts up: the logo's 1 on a yellow tile, beside the winner.
        c.fillStyle = BALL;
        c.beginPath();
        c.roundRect(90, 150, 430, 600, 60);
        c.fill();
        c.fillStyle = INK;
        const [x, y, wide, tall] = ONE_BOX.split(' ').map(Number);
        const k = 400 / tall;
        c.save();
        c.translate(90 + (430 - wide * k) / 2, 250);
        c.scale(k, k);
        c.translate(-x, -y);
        c.fill(new Path2D(ONE));
        c.restore();
        bib(c, batting, 600, 205, 110);
        c.fillStyle = '#fff';
        c.textAlign = 'left';
        c.font = `700 92px ${body}`;
        c.fillText('Champions', 740, 292);
        c.fillStyle = BALL;
        type(c, batting.short, 592, 530, 260, 920, 'semi-condensed');
        c.fillStyle = '#fff';
        c.font = `700 92px ${body}`;
        c.fillText('Won by 5 wickets', 600, 690);
        return;
      }
      const middle = w / 2;
      // Live, in white, because red is hard to read on blue.
      c.beginPath();
      c.roundRect(middle - 190, 76, 172, 76, 12);
      c.fill();
      c.fillStyle = RED;
      c.textAlign = 'center';
      c.font = `700 54px ${body}`;
      c.fillText('Live', middle - 104, 133);
      c.fillStyle = '#fff';
      c.textAlign = 'left';
      c.font = `700 66px ${body}`;
      c.fillText('Final', middle + 14, 136);
      [batting, bowling].forEach((t, side) => {
        const left = side === 0;
        const edge = left ? 84 : w - 84;
        bib(c, t, left ? edge : edge - 104, 196, 104);
        c.fillStyle = '#fff';
        c.textAlign = left ? 'left' : 'right';
        c.font = `900 88px ${body}`;
        c.fillText(t.short, left ? edge + 128 : edge - 128, 278);
        c.fillStyle = left ? BALL : '#fff';
        const text = left ? score : '97';
        type(c, text, left ? edge - 8 : edge + 8, 640, 400, left ? 860 : 520, 'condensed');
      });
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = `800 104px ${body}`;
      c.fillText(need, middle, 806);
    }),
  );
  const screen = box(INK, live[0]);
  screen.scale.set(SCREEN.w, SCREEN.h, 0.7);
  screen.position.z = SCREEN.z;
  const screenSkins = screen.material as THREE.MeshBasicMaterial[];
  screenSkins.forEach((skin) => {
    skin.clippingPlanes = ground;
    skin.clipShadows = true;
  });

  /** The scorer's phone lies on the court. One unit is 100 pixels of its face. */
  const PHONE = { w: 8.7, d: 13.6, h: 0.8, z: 4 };
  const KEY = { w: 250, h: 226, left: 36, top: 556, gap: 24 };
  const RUNS = ['0', '1', '2', '3', '4', '6'];
  const keyAt = (i: number) => ({
    x: KEY.left + (i % 3) * (KEY.w + KEY.gap),
    y: KEY.top + Math.floor(i / 3) * (KEY.h + KEY.gap),
  });
  const pads = CHASE.map(({ score, need, key }) =>
    paint(PHONE.w * 100, PHONE.d * 100, (c, w, h) => {
      c.fillStyle = INK;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.fillRect(18, 18, w - 36, h - 36);
      c.fillStyle = COURT;
      c.fillRect(18, 18, w - 36, 510);
      bib(c, batting, 48, 48, 96);
      c.fillStyle = '#fff';
      c.textAlign = 'left';
      c.font = `900 68px ${body}`;
      c.fillText(batting.name, 168, 120);
      c.fillStyle = BALL;
      type(c, score, 42, 382, 290, w * 0.8, 'condensed');
      c.fillStyle = '#fff';
      c.font = `800 ${need.length > 20 ? 70 : 82}px ${body}`;
      c.fillText(need, 46, 486);
      const pad = (x: number, y: number, wide: number, tall: number, bg: string, edge: string) => {
        c.fillStyle = bg;
        c.strokeStyle = edge;
        c.lineWidth = 5;
        c.beginPath();
        c.roundRect(x, y, wide, tall, 26);
        c.fill();
        c.stroke();
      };
      RUNS.forEach((run, i) => {
        const { x, y } = keyAt(i);
        const four = i > 3;
        // The key just tapped stays pressed, so it reads from across the page.
        const down = run === key;
        pad(x, y, KEY.w, KEY.h, down ? COURT : four ? '#e4ecfd' : '#fff', four ? COURT : '#8593ac');
        c.fillStyle = down ? '#fff' : four ? COURT : INK;
        type(c, run, x + 30, y + 176, 180, KEY.w - 40, 'condensed');
      });
      ['Wide', 'No ball', 'Wicket'].forEach((word, i) => {
        const { x, y } = keyAt(6 + i);
        const out = i === 2;
        pad(x, y, KEY.w, 176, out ? '#fde8e6' : '#fff', out ? '#bf1d1d' : '#8593ac');
        c.fillStyle = out ? '#bf1d1d' : INK;
        c.textAlign = 'center';
        c.font = `700 66px ${body}`;
        c.fillText(word, x + KEY.w / 2, y + 110);
      });
      // The bar along the bottom of a phone.
      c.fillStyle = INK;
      c.beginPath();
      c.roundRect(w / 2 - 130, h - 60, 260, 16, 8);
      c.fill();
    }),
  );
  const phone = box(INK, undefined, pads[0]);
  phone.position.z = PHONE.z;
  phone.scale.set(PHONE.w, PHONE.h, PHONE.d);
  stops[3].add(screen, phone);
  /** Where the ball touches a key: its right half, so the number stays in view. */
  const onKey = (run: string): V3 => {
    const { x, y } = keyAt(RUNS.indexOf(run));
    return [
      (x + KEY.w * 0.82) / 100 - PHONE.w / 2,
      PHONE.h + FINAL_BALL,
      PHONE.z - PHONE.d / 2 + (y + KEY.h * 0.5) / 100,
    ];
  };

  // Each tap sends a ring across the floor to the screen.
  const rings = [0, 1].map(() => {
    const m = new THREE.Mesh(
      keep(new THREE.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2)),
      keep(new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false })),
    );
    m.renderOrder = -5;
    m.position.set(0, 0.017, PHONE.z);
    stops[3].add(m);
    return m;
  });
  // Paper for the winners. Each piece has its own way up and down, always the same one.
  const PAPER = 120;
  const paper = new THREE.InstancedMesh(unit, keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), PAPER);
  paper.castShadow = true;
  paper.frustumCulled = false;
  const chance = (n: number) => {
    const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
  };
  // Half goes up behind the big screen and half out beside the phone, so none of it covers the score or the winner.
  const flecks = Array.from({ length: PAPER }, (_, i) => {
    paper.setColorAt(i, new THREE.Color(['#ffffff', batting.bg, '#a9c0f5'][i % 3]));
    const behind = i % 2 === 0;
    const side = i % 4 < 2 ? -1 : 1;
    return {
      from: (behind ? [side * 3, SCREEN.h * 0.7, SCREEN.z - 2] : [side * 5, 0.5, 5]) as V3,
      x: behind ? (chance(i) - 0.5) * 28 : side * lerp(5.6, 13, chance(i)),
      z: behind ? SCREEN.z - lerp(1.5, 7, chance(i + 200)) : lerp(1, 12, chance(i + 200)),
      top: behind ? lerp(12, 17, chance(i + 400)) : lerp(1.6, 4.6, chance(i + 400)),
      fall: behind ? lerp(5, 9, chance(i + 500)) : lerp(2, 4, chance(i + 500)),
      size: lerp(0.3, 0.55, chance(i + 600)),
    };
  });
  stops[3].add(paper);

  /* ---------- 4: the code ---------- */
  const n = code.length;
  // Blocks settle almost flat and the border is four blocks wide, so a phone camera can read it.
  const cell = 14 / n;
  const REST = 0.07;
  const plate = box('#ffffff');
  plate.scale.set(14 + cell * 8, 0.5, 14 + cell * 8);
  const cells: { x: number; z: number; far: number }[] = [];
  code.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) {
        cells.push({
          x: (x - n / 2 + 0.5) * cell,
          z: (y - n / 2 + 0.5) * cell,
          far: Math.hypot(x - n / 2, y - n / 2) / (n * 0.7),
        });
      }
    }),
  );
  const inkSide = flat('#24407f');
  const inkFront = flat('#16285c');
  const inkTop = flat(INK);
  const blocks = new THREE.InstancedMesh(
    cube,
    [inkSide, inkSide, inkTop, inkSide, inkFront, inkSide],
    Math.max(1, cells.length),
  );
  blocks.castShadow = true;
  blocks.frustumCulled = false;
  stops[4].add(plate, blocks);

  /* ---------- what the ball does at each stop ---------- */
  const RADIUS = 1;
  const TOP = 1; // slab height
  const LIFT = 1.1; // how far the leading slab rises

  function auctionBall(u: number): V3 {
    const beat = Math.min(beatAt(u), LAST_BID);
    // Lands on the empty half of the slab, behind the letters.
    const spotOn = (team: number) => slabAt(team)[0] + 0.4;
    const x = spotOn(BIDS[beat].team);
    const y = TOP + LIFT + RADIUS;
    const z = slabAt(0)[2] - 1.9;
    if (beatAt(u) < LAST_BID) {
      const hop = clamp((u - BEATS[beat + 1] + HOP) / HOP);
      const nx = spotOn(BIDS[beat + 1].team);
      const high = 2.2 + Math.abs(nx - x) * 0.2;
      return [lerp(x, nx, hop), y + Math.sin(hop * Math.PI) * high - (hop > 0 && hop < 1 ? LIFT * 0.4 : 0), z];
    }
    // One bounce for each call.
    const since = beatAt(u) - LAST_BID;
    if (since > 0) {
      const f = clamp((u - BEATS[LAST_BID + since]) / BOUNCE);
      return [x, y + Math.sin(f * Math.PI) * [0, 1.6, 2.4, 3.6][since], z];
    }
    return [x, y, z];
  }

  function gameBall(game: Game, f: number): V3 {
    const r = 0.8;
    switch (game) {
      case 'cricket': {
        // Down the pitch, one bounce, then through the stumps and out to the side.
        const down = (along: number, y: number, side: number): V3 => [
          along * Math.cos(PITCH) + side * Math.sin(PITCH),
          y,
          side * Math.cos(PITCH) - along * Math.sin(PITCH),
        ];
        if (f < 0.55) {
          const g = f / 0.55;
          return down(lerp(-3.6, 2, g), lerp(4.4, r, g * g), lerp(1.2, 0, g));
        }
        const g = (f - 0.55) / 0.45;
        return down(lerp(2, 7.4, g), r + Math.sin(g * Math.PI * 0.62) * 1.5, g > 0.6 ? (g - 0.6) * 6 : 0);
      }
      case 'football':
        return [
          lerp(-3, 13.3, f),
          r + Math.sin(f * Math.PI * 0.8) * 3.2,
          lerp(3.4, -1.9, f) + Math.sin(f * Math.PI) * 3.4,
        ];
      case 'basketball': {
        if (f < 0.7) {
          const g = f / 0.7;
          return [lerp(-2.5, 9.6, g), lerp(2.2, 6.4, g) + Math.sin(g * Math.PI) * 5, lerp(2.5, 0, g)];
        }
        const g = (f - 0.7) / 0.3;
        return [9.6, lerp(6.4, r, g * g), 0];
      }
      default:
        // Beside the plus, not on it: yellow on white is hard to see. A new sport comes up with each bounce.
        return [5.6, r + Math.abs(Math.sin(f * Math.PI * EXAMPLES.length)) * 2.6, -2.9];
    }
  }
  function matchBall(u: number): V3 {
    const { index, f } = gameAt(u);
    const start = gameBall(GAMES[index], 0);
    if (f < DRAWN && index > 0) {
      const from = gameBall(GAMES[index - 1], 1);
      const k = ease(f / DRAWN);
      return [
        lerp(from[0], start[0], k),
        lerp(from[1], start[1], k) + Math.sin(k * Math.PI) * 4,
        lerp(from[2], start[2], k),
      ];
    }
    return gameBall(GAMES[index], played(f));
  }

  function finalBall(u: number): V3 {
    // Waits on the court beside the phone, clear of its screen.
    const keys: V3[] = [[7.6, FINAL_BALL, 6.4], onKey('4'), onKey('6')];
    const beat = FINAL_BEATS.findLastIndex((b) => u >= b);
    if (beat < 2) {
      const hop = clamp((u - FINAL_BEATS[beat + 1] + TAP) / TAP);
      const [a, b] = [keys[beat], keys[beat + 1]];
      return [lerp(a[0], b[0], hop), lerp(a[1], b[1], hop) + Math.sin(hop * Math.PI) * 3.6, lerp(a[2], b[2], hop)];
    }
    // Hit for six: up over the phone, and down on top of the big screen.
    const f = clamp((u - FINAL_BEATS[2]) / SIX);
    const [x, y, z] = keys[2];
    return [lerp(x, 6.6, f), lerp(y, SCREEN.h + FINAL_BALL, f) + Math.sin(f * Math.PI) * 4.2, lerp(z, SCREEN.z, f)];
  }

  function ballAt(at: number, u: number): V3 {
    if (at === 0) return [0, 1.75, 0];
    if (at === 1) return auctionBall(u);
    if (at === 2) return matchBall(u);
    if (at === 3) return finalBall(u);
    return [lerp(-12.5, -11, ease(u * 5)), 1, 8.8];
  }
  const sizeAt = (at: number, u: number) =>
    at === 0 ? 1.75 : at === 2 ? lerp(1, 0.8, clamp(u * 12)) : at === 3 ? FINAL_BALL : 1;

  /** Where the camera stands for each sport. */
  const SIDE = [-9, -8, -7, 3];
  function viewAt(at: number, u: number): View {
    // Beside the words on a small screen, the wide scenes step back to leave them room.
    const small = size.w > size.h && size.w < 760;
    if (at === 0) return { from: [-1.5, 3.4, 13.5], look: [0, 2.5, 0], back: small ? 1.2 : 1, tall: 0.62 };
    if (at === 1)
      return { from: [lerp(-5, 5, u), lerp(17, 20, u), 27], look: [lerp(0.6, 0, u), 0, 3.2], back: 1.02, tall: 0.7 };
    if (at === 2) {
      const { index, f } = gameAt(u);
      const x = lerp(SIDE[Math.max(0, index - 1)], SIDE[index], span(f, 0, DRAWN)) + f * 1.5;
      // The visitor's own court is a name to read, so the camera looks down on it more.
      const square = size.w <= size.h && size.w > size.h * 0.8;
      const goal = index === 1 ? span(f, 0, DRAWN) : index === 2 ? 1 - span(f, 0, DRAWN) : 0;
      const own = span(index === GAMES.length - 1 ? f : 0, 0, DRAWN);
      const round = index === 0 ? 1 : index === 1 ? 1 - span(f, 0, DRAWN) : own;
      return {
        // Close to square there is more width than height, so the camera stays lower.
        from: [x, lerp(square ? 13 : 19, 25, own), lerp(27, 22, own)],
        look: [0.7, 1.2, 0.9 * own],
        // The football goal stands behind its line, so that court needs a little more room.
        back: (small ? (size.w < 466 ? 1.5 : 1.3) : 1.1) + 0.12 * goal,
        // The cricket oval is taller on screen than the other courts, and so is the visitor's own, seen from higher up.
        tall: square ? lerp(size.h <= 420 ? 0.46 : 0.52, size.h <= 420 ? 0.56 : 0.6, round) : index === 0 ? 0.66 : 0.6,
      };
    }
    if (at === 3)
      return {
        from: [lerp(-6, 4, ease(u)), 18.5, 26],
        look: [0, size.w < size.h ? 2.7 : 3.7, 0],
        back: size.w < size.h ? 0.98 : 1.03,
        tall: 0.86,
      };
    const k = ease(u * 5);
    return {
      from: [lerp(-12, 0, k), lerp(13, 31, k), lerp(23, 4, k)],
      look: [0, 0, lerp(1, 0, k)],
      back: size.w > size.h ? 1.28 : 1.08,
      tall: 0.84,
    };
  }

  /* ---------- drawing a frame ---------- */
  const matrix = new THREE.Matrix4();
  const last = new THREE.Vector3(0, 1.75, 0);
  const now = new THREE.Vector3();
  const move = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const from = new THREE.Vector3();
  const look = new THREE.Vector3();
  const other = new THREE.Vector3();
  const turn = new THREE.Euler();
  const tilt = new THREE.Quaternion();
  const grown = new THREE.Vector3();
  /** Which ball of the final was hit last, and how many seconds ago. */
  let tapped = 0;
  let since = LONG_AGO;
  let settled = false;
  let kick = 0;
  let idle = 0;
  let lively = 1;
  let spotNow = { at: 0, line: 0 };
  let kickSpeed = 0;
  let size = { w: 1, h: 1 };
  let drawnWave = -1;
  // A jump: the ball and camera leave from where they were and make one flight to the new place.
  const flight = {
    t: 1,
    seconds: 1,
    from: 0,
    ball: new THREE.Vector3(),
    eye: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };
  const eyeNow = new THREE.Vector3();
  const lookNow = new THREE.Vector3();

  const place = (v: THREE.Vector3, p: V3, stop: number) => v.set(p[0], p[1], p[2] - stop * GAP);

  function render({ at, u, leg }: Spot, time: number, dt: number, still: boolean, room: Room) {
    // Ball
    const a = ballAt(at, u);
    place(now, a, at);
    let radius = sizeAt(at, u);
    if (leg > 0) {
      place(other, ballAt(at + 1, 0), at + 1);
      now.lerp(other, leg);
      // The first camera sits low and the auction ends on top of a slab, so a full bounce there would leave the picture.
      const bounce =
        at > 1 ? 5.5 : at === 1 ? lerp(2, 5.5, leg) : size.w < size.h ? lerp(1.6, 5.5, leg) : lerp(3, 5.5, leg);
      now.y += Math.abs(Math.sin(leg * Math.PI * 2)) * bounce * (1 - leg * 0.45);
      // Around the bid on the floor, not over its digits.
      if (at === 0) now.x += Math.sin(leg * Math.PI) * (size.w < size.h ? 4.5 : 5.2);
      radius = lerp(radius, sizeAt(at + 1, 0), leg);
    }
    // Waiting on the first screen it bounces a few times and then rests, so it never keeps moving beside the words.
    const line = at + u + leg;
    idle = at > 0 || line !== spotNow.line || kick > 0 ? 0 : idle + dt;
    spotNow = { at, line };
    lively = lerp(lively, idle < 3.6 ? 1 : 0, 1 - Math.exp(-dt * 3));
    if (lively < 0.002) lively = 0;
    if (at === 0 && !still) now.y += Math.abs(Math.sin(time * 2.6)) * 1.5 * lively * (1 - clamp(leg * 5));
    flight.t = still ? 1 : Math.min(1, flight.t + dt / flight.seconds);
    const flown = ease(flight.t);
    const arc = Math.sin(flown * Math.PI);
    // A jump over several stops leaves out what it passes, so nothing half seen hangs over the words it is going to.
    const [near, far] = [Math.min(flight.from, at), Math.max(flight.from, at)];
    stops.forEach((group, i) => (group.visible = flight.t === 1 || i <= near || i >= far));
    if (flight.t < 1) {
      now.lerpVectors(flight.ball, now, flown);
      // Low enough to stay in the picture when the camera is looking down.
      now.y += arc * 2.5;
    }
    if (still) kick = kickSpeed = 0;
    if (kick > 0 || kickSpeed > 0) {
      kickSpeed -= 46 * dt;
      kick = Math.max(0, kick + kickSpeed * dt);
      if (kick === 0) kickSpeed = 0;
    }
    now.y += kick;
    squash.position.copy(now);

    move.subVectors(now, last);
    const flatMove = Math.hypot(move.x, move.z);
    if (flatMove > 0.0001 && flatMove < 12) {
      axis.set(move.z, 0, -move.x).normalize();
      ball.rotateOnWorldAxis(axis, flatMove / radius);
    } else if (at === 0 && !still) ball.rotateOnWorldAxis(axis.set(0.3, 1, 0.1).normalize(), dt * 0.7 * lively);
    const speed = dt > 0 ? move.y / dt : 0;
    const rest = at === 0 && leg < 0.02 ? now.y - 1.75 : 1;
    const pressed = still ? 0 : clamp(1 - rest / 0.35) * 0.13 * lively;
    const stretch = still ? 0 : clamp(Math.abs(speed) / 60) * 0.12;
    squash.scale.set(
      radius * (1 + pressed * 0.6 - stretch * 0.5),
      radius * (1 - pressed + stretch),
      radius * (1 + pressed * 0.6 - stretch * 0.5),
    );
    if (pressed) squash.position.y -= pressed * radius;
    last.copy(now);

    const cruising = flight.t < 1 && Math.abs(flight.look.z - -at * GAP) > GAP / 2 ? arc : 0;
    trail.opacity = Math.max(
      cruising,
      // Gone before the words come in, so the near sideline never runs into them.
      at === 0 ? 1 - span(leg, 0.56, 0.74) : span(leg, 0.08, 0.2) * (1 - span(leg, 0.54, 0.7)),
    );
    route.forEach((d, k) => {
      const z = -k * 5;
      // Only between the two courts, so it never crosses the one it left or the one it is going to.
      d.visible = cruising > 0 && z < -near * GAP - 20 && z > -far * GAP + 16;
    });
    // Leaving the first screen most of them are far off, so they come together. One or two alone look like a mistake.
    const first = (k: number) => (at === 0 ? 0.27 + k * 0.012 : 0.08 + k * 0.07);
    draws.forEach((m, i) => {
      m.material.opacity = at === i + 1 ? span(leg, 0.06, 0.2) * (1 - span(leg, 0.62, 0.78)) : 0;
      m.visible = m.material.opacity > 0;
    });
    dashes.forEach((set, i) =>
      set.forEach((d, k) =>
        d.userData.grow(i === at ? span(leg, first(k), first(k) + 0.12) * (1 - span(leg, 0.66, 0.84)) : 0),
      ),
    );

    // Auction
    // The first bid is up as the ball comes in to land on it.
    const beat = at < 1 ? (leg > 0.7 ? 0 : -1) : at > 1 ? SOLD : beatAt(u);
    const leader = beat < 0 ? -1 : BIDS[Math.min(beat, LAST_BID)].team;
    const tight = size.w > size.h ? size.w < 600 : size.h < 500 || size.w < 350;
    const tops = tight ? (bareLids ??= TEAMS.map((t) => lid(t, true))) : lids;
    slabs.forEach((s, i) => {
      const skin = (s.material as THREE.MeshBasicMaterial[])[2];
      if (skin.map !== tops[i]) skin.map = tops[i];
      const want = TOP + (i === leader ? LIFT : 0);
      s.scale.y = still ? want : lerp(s.scale.y, want, 1 - Math.exp(-dt * 16));
    });
    const p = prices[beat === SOLD ? BIDS.length : clamp(beat, 0, LAST_BID)];
    if (price.material.map !== p) price.material.map = p;
    const c = calls[clamp(beat - LAST_BID, 0, 3)];
    if (call.material.map !== c) call.material.map = c;
    const loud = beat === SOLD ? 1.6 : 1;
    // The caption lands once the ball has gone past, so the two never cross.
    call.material.opacity = at === 0 ? span(leg, 0.7, 0.84) : 1;
    call.scale.set(18.5 * loud, 1, 2.9 * loud);
    call.position.z = 11.3 + (loud - 1) * 1.2;

    // Sports
    const { index: game, f } = at < 2 ? { index: 0, f: at === 1 ? span(leg, 0.2, 0.62) : 0 } : gameAt(at > 2 ? 1 : u);
    const own = GAMES.length - 1;
    games.forEach((g, i) => {
      let grow = 0;
      if (i === game) grow = (at < 2 ? f : i === 0 ? 1 : span(f, 0, DRAWN)) * flown;
      // One court is still leaving as the next one is drawn, so the floor is never bare.
      let out = 1;
      let marks = 1;
      if (at === 2 && i === game && i < own) {
        out = 1 - span(f, 0.9, 1) * 0.5;
        marks = 1 - span(f, 0.88, 1);
      }
      if (at === 2 && i === game - 1 && flown === 1) {
        grow = 0.5 * (1 - span(f, 0, 0.09));
        marks = 0;
      }
      // The outline goes down first, then the markings inside it. The markings also leave first.
      const edge = at === 2 && i === game && i > 0 ? Math.max(grow, span(f, -0.12, DRAWN * 0.6) * flown) : grow;
      const sides = i === 0 ? 1 : 4;
      g.lines.forEach((l, k) => l.userData.grow((k < sides ? edge : grow * marks) * out));
      propGroups[i].scale.y = Math.max(0.0001, grow * out);
      propGroups[i].visible = grow * out > 0.001;
      if (i === own) {
        const { name, rule } =
          EXAMPLES[clamp(Math.floor(played(at === 2 && i === game ? f : 0) * EXAMPLES.length), 0, EXAMPLES.length - 1)];
        write(typed || name, typed ? 'Your rules' : rule);
        nameDecal.visible = grow > 0;
        // On a tall screen the letters would run into the edge on the way out.
        nameDecal.material.opacity = at === 2 && size.w < size.h ? grow * (1 - span(leg, 0.14, 0.34)) : grow;
      }
    });
    // The far stumps go flying once the ball reaches them.
    const hit = GAMES[game] === 'cricket' && at === 2 ? span(played(f), SCORES.cricket, 1) : 0;
    farStumps.forEach((s, i) => {
      s.rotation.z = -hit * [0.9, 1.3, 0.7, 2.4][i];
      s.position.x = WICKET + hit * [0.4, 0.8, 0.3, 2.6][i];
      s.position.y = (i === 3 ? 2.8 : 0) + hit * [0, 0.2, 0, 1.4][i];
    });

    // The final
    const tap = at < 3 ? 0 : at > 3 ? 2 : FINAL_BEATS.findLastIndex((b) => u >= b);
    if (tap !== tapped) since = tap > tapped && at === 3 && !still ? 0 : LONG_AGO;
    else since += dt;
    tapped = tap;
    const rise = at < 3 ? (at === 2 ? span(leg, 0.3, 0.62) : 0) : 1;
    screen.position.y = lerp(-SCREEN.h - 0.2, 0, rise);
    phone.scale.y = Math.max(0.001, PHONE.h * (at < 3 ? (at === 2 ? span(leg, 0.5, 0.72) : 0) : 1));
    screen.visible = phone.visible = rise > 0;
    if (screenSkins[4].map !== live[tap]) screenSkins[4].map = live[tap];
    const face = (phone.material as THREE.MeshBasicMaterial[])[2];
    if (face.map !== pads[tap]) face.map = pads[tap];
    rings.forEach((m, i) => {
      const f = clamp((since - i * 0.14) / 0.75);
      m.visible = at === 3 && f > 0 && f < 1;
      m.scale.setScalar(lerp(5, 17, f));
      m.material.opacity = 1 - f;
    });
    paper.visible = tap === 2 && since > 0;
    if (paper.visible && !(since > PARTY && settled)) {
      settled = since > PARTY;
      flecks.forEach((p, i) => {
        // Thrown up fast, then down at the speed paper falls.
        const t = Math.min(since, PARTY);
        const rose = 0.5;
        const up = clamp(t / rose);
        const y = Math.max(0.05, lerp(p.from[1], p.top, Math.sin((up * Math.PI) / 2)) - Math.max(0, t - rose) * p.fall);
        const out = up * 0.5 + 0.5 * clamp((t - rose) / (p.top / p.fall));
        const down = y <= 0.05;
        turn.set(down ? 0 : t * p.fall, i, down ? 0 : t * p.fall * 0.7);
        matrix.compose(
          other.set(lerp(p.from[0], p.x, out), y, lerp(p.from[2], p.z, out)),
          tilt.setFromEuler(turn),
          grown.setScalar(p.size),
        );
        paper.setMatrixAt(i, matrix);
      });
      paper.instanceMatrix.needsUpdate = true;
    }

    // Code
    const wave = at < 3 ? 0 : at === 3 ? leg * 0.7 : lerp(0.7, 2.6, clamp(u * 5));
    if (wave !== drawnWave) {
      drawnWave = wave;
      cells.forEach((q, i) => {
        const k = clamp(wave * 1.3 - q.far);
        const h = k <= 0 ? 0.001 : k < 1 ? Math.sin(k * Math.PI) * 3.4 + k * REST : REST;
        matrix.makeScale(cell * 1.01, h, cell * 1.01).setPosition(q.x, 0.5, q.z);
        blocks.setMatrixAt(i, matrix);
      });
      blocks.instanceMatrix.needsUpdate = true;
    }

    // Camera
    const wide = size.w / size.h;
    const v = viewAt(at, u);
    place(from, v.from, at);
    place(look, v.look, at);
    let hero = at === 0 ? 1 : 0;
    let away = v.back ?? 1;
    let tall = v.tall;
    if (leg > 0) {
      const next = viewAt(at + 1, 0);
      const k = ease(leg);
      from.lerp(place(other, next.from, at + 1), k);
      look.lerp(place(other, next.look, at + 1), k);
      hero *= 1 - k;
      away = lerp(away, next.back ?? 1, k);
      tall = lerp(tall, next.tall, k);
      // Straighten up on the way, so the next stop comes in whole instead of off to one side.
      // Look a little higher leaving the first stop, so the slabs rise out of the haze below the top bar.
      if (at === 0) look.y += Math.sin(leg * Math.PI) * (size.w < size.h ? 4.2 : 3);
      // Leaving the auction the ball is up on a slab, so the camera looks up with it.
      if (at === 1 && wide > 1) look.y += Math.sin(leg * Math.PI) * 3.5;
      const swing = Math.sin(leg * Math.PI) * (size.w < size.h ? 0.85 : 0.45);
      from.x = lerp(from.x, look.x, swing);
    }
    const back =
      Math.max(1, lerp(1.22, 0.86, hero) / wide) * (wide > 1 ? lerp(Math.max(1.32, 2.05 / wide), 1, hero) : 1);
    camera.position.copy(look).addScaledVector(other.subVectors(from, look), back * away);
    if (flight.t < 1) {
      const high = camera.position.y;
      camera.position.lerpVectors(flight.eye, camera.position, flown);
      // Height comes first, so the next scene is seen from above as it arrives and not cut by the top bar.
      camera.position.y = lerp(flight.eye.y, high, flown ** 0.6);
      look.lerpVectors(flight.look, look, flown);
    }
    eyeNow.copy(camera.position);
    lookNow.copy(look);
    camera.lookAt(look);
    camera.aspect = wide;
    if (wide > 1) {
      camera.zoom = 1;
      // The bid rushes past the heading on the way in, so the court moves over to give it room.
      const aside = at === 0 ? Math.sin(leg * Math.PI) * 0.05 : 0;
      camera.setViewOffset(size.w, size.h, -size.w * (lerp(0.225, 0.2, hero) + aside), 0, size.w, size.h);
    } else {
      camera.zoom = clamp((room.bottom - room.top) / (tall * size.w), 0.18, 1);
      // The columns stand on the floor, so to look centered they sit a little above the middle.
      const low = at === 3 ? 1 - leg : at === 2 ? leg : 0;
      const middle = lerp(room.top, room.bottom, 0.55 - low * 0.03);
      camera.setViewOffset(size.w, size.h, 0, size.h / 2 - middle, size.w, size.h);
    }
    const fog = scene.fog as THREE.Fog;
    const reach = camera.position.distanceTo(look);
    fog.near = reach + 24;
    fog.far = reach + 56;

    sun.target.position.set(0, 0, look.z);
    sun.position.set(-15, 30, look.z + 15);
    renderer.render(scene, camera);
  }

  return {
    render,
    /** What the visitor plays. With nothing typed the court shows examples. */
    setSport(name: string) {
      typed = name;
    },
    /** Call just before drawing a place the page has jumped to. */
    fly(seconds: number) {
      flight.ball.copy(last);
      flight.eye.copy(eyeNow);
      flight.look.copy(lookNow);
      flight.from = spotNow.at;
      flight.seconds = seconds;
      flight.t = 0;
    },
    /** Something is still moving on its own, so the next frame will differ from this one. */
    awake: () =>
      (spotNow.at === 0 && lively > 0) ||
      (spotNow.at === 3 && since < PARTY) ||
      kick > 0 ||
      kickSpeed > 0 ||
      flight.t < 1,
    /** How much of a jump is behind it, from 0 to 1. */
    flown: () => flight.t,
    kick() {
      if (kick < 0.2) kickSpeed = 21;
    },
    resize(w: number, h: number) {
      size = { w, h };
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h, false);
    },
    dispose() {
      blocks.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
