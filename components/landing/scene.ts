import * as THREE from 'three';
import { G, ONE, ONE_BOX } from '@/components/brand/paths';
import { TEAMS, clamp, ease, lerp, money, span } from '@/components/landing/kit';

/** Where the page has scrolled to: `u` through stop `at`, then `leg` of the way to the next one. */
export type Spot = { at: number; u: number; leg: number };

export const STOPS = 5;
/** The order the sports are played in. The last stop is whatever the visitor types. */
export const GAMES = ['cricket', 'football', 'basketball', 'volleyball', 'kabaddi', 'custom'] as const;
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
/** When Royals win and draw level on points, and when run rate lifts them past Hawks. */
export const TABLE_BEATS = [0, 0.44, 0.62];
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
  volleyball: 0.97,
  kabaddi: 0.6,
  custom: 2,
};
export const hasScored = (u: number) => {
  const { index, f } = gameAt(u);
  return played(f) >= SCORES[GAMES[index]];
};
export const BIDS = [
  { team: 1, bid: 400 },
  { team: 2, bid: 700 },
  { team: 1, bid: 1100 },
  { team: 0, bid: 1250 },
];
/** When each bid lands, then "once", "twice" and "sold", as a share of the auction's scroll. */
export const BEATS = [0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.86];
export const beatAt = (u: number) => BEATS.findLastIndex((b) => u >= b);
/** How long the hop to the next bid takes, and the bounce for each call after the last one. */
const HOP = 0.1;
const BOUNCE = 0.08;
/** Where the page goes to play each step of the auction and the table, with the ball at rest. */
export const BID_STEPS = BEATS.map((b, i) => b + (i > 3 ? 0.09 : 0.04));
export const TABLE_STEPS = [0.26, 0.55, 0.8];
/** Where the auction comes to rest if the page stops while the ball is in the air. */
export function restingBid(u: number) {
  const beat = beatAt(u);
  if (beat > 3) return Math.max(u, BEATS[beat] + BOUNCE);
  const next = BEATS[beat + 1];
  if (beat === 3 || u <= next - HOP) return u;
  // Just past the bid, so rounding can't leave the price a step behind the ball.
  return u < next - HOP / 2 ? next - HOP : next + 0.005;
}
/** When the ball hops from column to column: straight up to the leader, then over to Royals as they rise. */
const HOPS = [0, 0.03, 0.14, 0.64];
const STEP = 0.1;
/** Where the table comes to rest: the columns always end up where the words say they are. */
export function restingTable(u: number) {
  if (u >= TABLE_BEATS[2]) return Math.max(u, TABLE_BEATS[2] + 0.16);
  if (u >= TABLE_BEATS[1]) return Math.max(u, TABLE_BEATS[1] + 0.1);
  return Math.max(u, HOPS[2] + STEP);
}

const COURT = '#0f4cd6';
const COURT_LINE = '#1f5ae0';
const SHADE = '#0a349b';
const INK = '#0a1b3d';
const BALL = '#ddf247';
const NAVY = '#16285c';
const GAP = 70;
const LINE = 0.3;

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
  scene.add(...dashes.flat());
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

  /** Navy would sink into the court, so it gets the white edge its bib has in the app. */
  /** Sets a team name in the text face. A long name is set smaller, not squeezed. */
  function fit(c: CanvasRenderingContext2D, name: string, size: number, max: number) {
    c.font = `900 ${size}px ${body}`;
    c.font = `900 ${Math.min(size, Math.floor((size * max) / c.measureText(name).width))}px ${body}`;
  }
  function edged(c: CanvasRenderingContext2D, bg: string, w: number, h: number) {
    if (bg !== NAVY) return;
    c.strokeStyle = '#fff';
    c.lineWidth = 22;
    c.strokeRect(0, 0, w, h);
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
  const SLAB = 7.4;
  const slabAt: [number, number][] = [
    [-4.1, -5.6],
    [4.1, -5.6],
    [-4.1, 2.85],
    [4.1, 2.85],
  ];
  /** The back row's words sit higher, or a front slab that rises would cut them off. */
  const lid = (t: (typeof TEAMS)[number], bare: boolean, up = slabAt[TEAMS.indexOf(t)][1] < 0 ? 32 : 0) =>
    paint(768, 768, (c, w, h) => {
      c.fillStyle = t.bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = t.fg;
      c.textAlign = 'left';
      if (bare) type(c, t.code, 48, 560, 560, w - 96, 'condensed');
      else {
        type(c, t.code, 48, 460 - up, 400 - up * 1.5, w - 96);
        fit(c, t.short, 170, w - 100);
        c.fillText(t.short, 50, 676 - up);
      }
      edged(c, t.bg, w, h);
    });
  const lids = TEAMS.map((t) => lid(t, false));
  // Where the names would be too small to read, only the letters, and larger. Only painted if a window needs them.
  let bareLids: typeof lids | null = null;
  const slabs = TEAMS.map((t, i) => {
    const m = box(t.bg, undefined, lids[i]);
    m.position.set(slabAt[i][0], 0, slabAt[i][1]);
    m.scale.set(SLAB, 1, SLAB);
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
  price.position.z = 10.9;
  const call = decal(18.5, 2.9, calls[0]);
  call.position.z = 15.4;
  stops[1].add(price, call);

  /* ---------- 2: five sports on one court ---------- */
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
  const vNet = net(13.4, 2);
  vNet.rotation.y = Math.PI / 2;
  vNet.position.set(0, 2.3, 0);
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
  const NAME = { w: 1536, h: 384 };
  const nameBoard = document.createElement('canvas');
  nameBoard.width = NAME.w;
  nameBoard.height = NAME.h;
  const nameMap = keep(new THREE.CanvasTexture(nameBoard));
  nameMap.colorSpace = THREE.SRGBColorSpace;
  nameMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const nameDecal = decal(22, 5.5, nameMap);
  nameDecal.position.z = 3.3;
  stops[2].add(nameDecal);
  function setSport(sport: string) {
    // Capitals, like every other floor stamp. The display face's C, S, U and W look the same in both cases.
    const name = sport.toUpperCase();
    const c = nameBoard.getContext('2d')!;
    c.clearRect(0, 0, NAME.w, NAME.h);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    type(c, name, NAME.w / 2, NAME.h * 0.52, 330, NAME.w - 24, name.length > 9 ? 'condensed' : '');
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
    volleyball: {
      lines: [...rect(12, 6), line(0, -6, 0, 6), line(-4, -6, -4, 6), line(4, -6, 4, 6)],
      props: [rod(0.26, 4.6, 0.26, 0, 0, -6.8), rod(0.26, 4.6, 0.26, 0, 0, 6.8), rod(0.1, 0.24, 13.4, 0, 4.3, 0), vNet],
    },
    kabaddi: {
      lines: [
        ...rect(12, 6.5),
        line(0, -6.5, 0, 6.5),
        line(-5, -6.5, -5, 6.5),
        line(5, -6.5, 5, 6.5),
        line(-7.4, -6.5, -7.4, 6.5),
        line(7.4, -6.5, 7.4, 6.5),
        line(-12, -5, 12, -5),
        line(-12, 5, 12, 5),
      ],
      props: [],
    },
    custom: { lines: rect(12, 7), props: plus },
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

  /* ---------- 3: the table ---------- */
  // Columns slide up through the floor, so anything under it is cut away.
  const ground = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
  // What each column says before the last result, once it is in, and after the top two trade places.
  const standings = [
    { team: 3, height: 4.9, says: ['2 pts|\u22120.66|4', '2 pts|\u22121.10|4', '2 pts|\u22121.10|4'] },
    { team: 2, height: 5.8, says: ['2 pts|\u22120.42|3', '2 pts|\u22120.42|3', '2 pts|\u22120.42|3'] },
    { team: 1, height: 8.6, says: ['4 pts|+0.38|1', '4 pts|+0.38|=1', '4 pts|+0.38|2'] },
    { team: 0, height: 8.6, says: ['2 pts|+0.52|2', '4 pts|+1.14|=1', '4 pts|+1.14|1'] },
  ];
  const FIRST = 8.6;
  const LEVEL = 7.8;
  const SECOND = 7;
  const columns = standings.map(({ team, height, says }, i) => {
    const t = TEAMS[team];
    const draw = (line: string, short: '' | 'name' | 'code') => {
      const [points, rate, place] = line.split('|');
      return paint(512, Math.round((512 * height) / 4.8), (c, w, h) => {
        c.fillStyle = t.bg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = t.fg;
        c.textAlign = 'left';
        // The navy column has a white frame, which needs some room from the words.
        const inset = t.bg === NAVY ? 10 : 0;
        // The team's letters from the auction floor are twice the size its name could be here.
        if (short === 'code') type(c, t.code, 38 + inset, 168 + inset, 176, w - 76 - inset * 2, 'semi-condensed');
        else if (short) type(c, t.short, 38 + inset, 136 + inset, 150, w - 76 - inset * 2, 'semi-condensed');
        else {
          fit(c, t.short, 112, w - 76 - inset * 3);
          c.fillText(t.short, 40 + inset, 112 + inset);
        }
        /** First place wears the 1 from the logo, as it does in the app. */
        const one = (top: number, high: number) => {
          const [x, y, , tall] = ONE_BOX.split(' ').map(Number);
          c.save();
          c.translate(44, top);
          c.scale(high / tall, high / tall);
          c.translate(-x, -y);
          c.fill(new Path2D(ONE));
          c.restore();
        };
        /** Two teams level for first. The display face sets the sign too close to the digit. */
        const level = (size: number, foot: number) => {
          c.font = `900 condensed ${size}px ${fontFamily}`;
          c.fillText('=', 38, foot);
          c.fillText('1', 38 + c.measureText('=').width + size * 0.08, foot);
        };
        if (short) {
          if (place === '1') one(224, 430);
          else if (place === '=1') level(330, 500);
          else {
            const [size, foot] = height > 8 ? [420, 550] : height > 5.5 ? [330, 470] : [270, 412];
            type(c, place, 38 + inset, foot, size, w - 52, 'semi-condensed');
          }
          edged(c, t.bg, w, h);
          return;
        }
        // The display face has a plus sign too small to read here.
        c.font = `800 100px ${body}`;
        c.fillText(points, 42 + inset, 226);
        c.font = `700 98px ${body}`;
        c.fillText(rate, 42 + inset, 328);
        if (place === '1') one(362, 365);
        else if (place === '=1') level(300, 580);
        else {
          const size = height > 8 ? 330 : height > 5.5 ? 250 : 155;
          type(c, place, 38 + inset, (height > 5.5 ? 362 : 346) + size * 0.72, size, w - 52, 'semi-condensed');
        }
        edged(c, t.bg, w, h);
      });
    };
    const faces = says.map((line) => draw(line, ''));
    // Too small to read points and run rates: just the team and its place. Only painted if a window needs them.
    const small: { name?: typeof faces; code?: typeof faces } = {};
    const face = (k: number, short: '' | 'name' | 'code') =>
      (short ? (small[short] ??= says.map((line) => draw(line, short))) : faces)[k];
    const m = box(t.bg, faces[0]);
    const skins = m.material as THREE.MeshBasicMaterial[];
    skins.forEach((skin) => {
      skin.clippingPlanes = ground;
      skin.clipShadows = true;
    });
    m.scale.set(4.8, height, 4.8);
    m.position.set((i - 1.5) * 5, 0, 0);
    stops[3].add(m);
    return { m, face, skin: skins[4], height };
  });
  /** How tall column `i` stands. The top two draw level, then trade places. */
  function heightAt(i: number, u: number) {
    if (i < 2) return columns[i].height;
    const level = span(u, TABLE_BEATS[1], TABLE_BEATS[1] + 0.1);
    const settled = span(u, TABLE_BEATS[2] + 0.02, TABLE_BEATS[2] + 0.16);
    const [before, after] = i === 2 ? [FIRST, SECOND] : [SECOND, FIRST];
    return lerp(lerp(before, LEVEL, level), after, settled);
  }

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
    const beat = Math.min(beatAt(u), 3);
    const spotOn = (team: number) => {
      const [x, z] = slabAt[team];
      // On the front row it lands to the right, clear of the name behind.
      return z > 0 ? [x + 2.5, z + 0.15] : [x + 0.3, z - 0.35];
    };
    const [x, z] = spotOn(BIDS[beat].team);
    const y = TOP + LIFT + RADIUS;
    const back = 2.3; // Lands behind the letters, so they can be read.
    if (beat < 3 && beatAt(u) < 4) {
      const hop = clamp((u - BEATS[beat + 1] + HOP) / HOP);
      const [nx, nz] = spotOn(BIDS[beat + 1].team);
      return [
        lerp(x, nx, hop),
        y + Math.sin(hop * Math.PI) * 3.4 - (hop > 0 && hop < 1 ? LIFT * 0.4 : 0),
        lerp(z, nz, hop) - back,
      ];
    }
    // One bounce for each call.
    const since = beatAt(u) - 3;
    if (since > 0) {
      const f = clamp((u - BEATS[3 + since]) / BOUNCE);
      return [x, y + Math.sin(f * Math.PI) * [0, 1.6, 2.4, 3.6][since], z - back];
    }
    return [x, y, z - back];
  }

  function gameBall(game: Game, f: number): V3 {
    const r = 0.8;
    switch (game) {
      case 'volleyball': {
        const legs = f * 3;
        const k = Math.min(2, Math.floor(legs));
        const g = legs - k;
        const xs = [-9, 8, -6, 9];
        const zs = [2, -2.5, 1, 3];
        return [lerp(xs[k], xs[k + 1], g), r + 1.4 + Math.sin(g * Math.PI) * 6, lerp(zs[k], zs[k + 1], g)];
      }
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
      case 'custom':
        // Beside the plus, not on it: yellow on white is hard to see.
        return [5.6, r + Math.abs(Math.sin(f * Math.PI * 3)) * 2.4 * (1 - f), -2.9];
      default:
        // Nobody plays kabaddi with a ball, so ours waits behind the line.
        return [lerp(-4, 0, Math.min(1, f * 2)), r + Math.abs(Math.sin(f * 9)) * 0.7 * (1 - f), 8.8];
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

  function tableBall(u: number): V3 {
    // Lands on the first, up to the leader for a wait while Royals draw level, then across as they rise.
    const k = HOPS.findLastIndex((t) => u >= t);
    const hop = clamp((u - HOPS[k]) / STEP);
    const at = (i: number): V3 => [(i - 1.5) * 5, heightAt(i, u) + 1, 0];
    const b = at(k);
    if (k === 0) return b;
    const a = at(k - 1);
    return [lerp(a[0], b[0], hop), lerp(a[1], b[1], hop) + Math.sin(hop * Math.PI) * 3, 0];
  }

  function ballAt(at: number, u: number): V3 {
    if (at === 0) return [0, 1.75, 0];
    if (at === 1) return auctionBall(u);
    if (at === 2) return matchBall(u);
    if (at === 3) return tableBall(u);
    return [lerp(-12.5, -11, ease(u * 5)), 1, 8.8];
  }
  const sizeAt = (at: number, u: number) => (at === 0 ? 1.75 : at === 2 ? lerp(1, 0.8, clamp(u * 12)) : 1);

  /** Where the camera stands for each sport. Volleyball needs an angle, or the net is a line. */
  const SIDE = [-9, -8, -7, -13, 1, 3];
  function viewAt(at: number, u: number): View {
    // Beside the words on a small screen, the wide scenes step back to leave them room.
    const small = size.w > size.h && size.w < 760;
    if (at === 0) return { from: [-1.5, 3.4, 13.5], look: [0, 2.5, 0], back: small ? 1.2 : 1, tall: 0.62 };
    if (at === 1)
      return { from: [lerp(-5, 5, u), lerp(20, 24, u), 29], look: [lerp(1, 0, u), 0, 3.6], back: 1.08, tall: 0.86 };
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
        look: [0.7, 1.2, 0],
        // The football goal stands behind its line, so that court needs a little more room.
        back: (small ? (size.w < 466 ? 1.5 : 1.3) : 1.1) + 0.12 * goal,
        // The cricket oval is taller on screen than the other courts, and so is the visitor's own, seen from higher up.
        tall: square ? lerp(size.h <= 420 ? 0.46 : 0.52, size.h <= 420 ? 0.56 : 0.6, round) : index === 0 ? 0.66 : 0.6,
      };
    }
    if (at === 3)
      return {
        from: [lerp(-11, 4, ease(u)), lerp(8, 9.5, u), 27],
        look: [size.w < size.h ? -0.1 : 0.6, 5, 0],
        back: size.w < size.h ? 0.99 : 1.14,
        tall: 0.66,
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
      now.y += Math.abs(Math.sin(leg * Math.PI * 3)) * bounce * (1 - leg * 0.45);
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
    dashes.forEach((set, i) =>
      set.forEach((d, k) =>
        d.userData.grow(i === at ? span(leg, first(k), first(k) + 0.12) * (1 - span(leg, 0.66, 0.84)) : 0),
      ),
    );

    // Auction
    // The first bid is up as the ball comes in to land on it.
    const beat = at < 1 ? (leg > 0.7 ? 0 : -1) : at > 1 ? 6 : beatAt(u);
    const leader = beat < 0 ? -1 : BIDS[Math.min(beat, 3)].team;
    const tight = size.w > size.h ? size.w < 600 : size.h < 500 || size.w < 350;
    const tops = tight ? (bareLids ??= TEAMS.map((t) => lid(t, true))) : lids;
    slabs.forEach((s, i) => {
      const skin = (s.material as THREE.MeshBasicMaterial[])[2];
      if (skin.map !== tops[i]) skin.map = tops[i];
      const want = TOP + (i === leader ? LIFT : 0);
      s.scale.y = still ? want : lerp(s.scale.y, want, 1 - Math.exp(-dt * 16));
    });
    const p = prices[beat === 6 ? 4 : clamp(beat, 0, 3)];
    if (price.material.map !== p) price.material.map = p;
    const c = calls[clamp(beat - 3, 0, 3)];
    if (call.material.map !== c) call.material.map = c;
    const loud = beat === 6 ? 1.6 : 1;
    // The caption lands once the ball has gone past, so the two never cross.
    call.material.opacity = at === 0 ? span(leg, 0.7, 0.84) : 1;
    call.scale.set(18.5 * loud, 1, 2.9 * loud);
    call.position.z = 15.4 + (loud - 1) * 1.2;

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

    // Table
    // A narrow phone still has room for names. The smallest windows only have room for letters.
    const team = !tight || at < 2 ? '' : size.h > size.w && size.h >= 500 ? 'name' : 'code';
    columns.forEach(({ m, face, skin, height }, i) => {
      const up = at < 3 ? (at === 2 ? span(leg, 0.28 + i * 0.07, 0.5 + i * 0.07) : 0) : 1;
      const stands = heightAt(i, at < 3 ? 0 : at > 3 ? 1 : u);
      m.position.y = lerp(-height - 0.2, stands - height, up);
      m.visible = up > 0;
      const says = face(at < 3 ? 0 : at > 3 ? 2 : TABLE_BEATS.findLastIndex((b) => u >= b), team);
      if (skin.map !== says) skin.map = says;
    });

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
    setSport,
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
    awake: () => (spotNow.at === 0 && lively > 0) || kick > 0 || kickSpeed > 0 || flight.t < 1,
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
