import * as THREE from 'three';
import { TEAMS, clamp, lerp, span } from '@/components/landing/kit';
import { FINAL_BEATS, SIX, TAP } from '@/components/landing/story';
import { INK, type Builder } from '@/components/landing/court/builder';
import { KEY, PHONE, RUNS, keyAt, paintFinal } from '@/components/landing/court/finalScreens';
import type { Frame, V3 } from '@/components/landing/court/frame';

const [royals] = TEAMS;
const SCREEN = { w: 19, h: 10.7, z: -7.4 };
/** The ball is a little smaller on the phone, so it sits on one key. */
export const FINAL_BALL = 0.8;
/** Seconds until the last piece of paper is down. */
const PARTY = 4.5;
const LONG_AGO = 99;
const PAPER = 120;

/** Where the ball touches a key: its right half, so the number stays in view. */
const onKey = (run: string): V3 => {
  const { x, y } = keyAt(RUNS.indexOf(run));
  return [
    (x + KEY.w * 0.82) / 100 - PHONE.w / 2,
    PHONE.h + FINAL_BALL,
    PHONE.z - PHONE.d / 2 + (y + KEY.h * 0.5) / 100,
  ];
};

export function finalBall(u: number): V3 {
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

/** Paper for the winners. Each piece has its own way up and down, always the same one. */
function buildPaper({ keep, unit }: Builder) {
  const paper = keep(
    new THREE.InstancedMesh(unit, keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), PAPER),
  );
  paper.castShadow = true;
  paper.frustumCulled = false;
  const chance = (n: number) => {
    const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
  };
  // Half goes up behind the big screen and half out beside the phone, so none of it covers the score or the winner.
  const flecks = Array.from({ length: PAPER }, (_, i) => {
    paper.setColorAt(i, new THREE.Color(['#ffffff', royals.bg, '#a9c0f5'][i % 3]));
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

  const matrix = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Euler();
  const tilt = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  let settled = false;
  /** Puts every piece where it is `since` seconds after it went up. */
  function fall(since: number) {
    if (since > PARTY && settled) return;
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
        spot.set(lerp(p.from[0], p.x, out), y, lerp(p.from[2], p.z, out)),
        tilt.setFromEuler(turn),
        scale.setScalar(p.size),
      );
      paper.setMatrixAt(i, matrix);
    });
    paper.instanceMatrix.needsUpdate = true;
  }

  return { mesh: paper, fall };
}

/** How many balls of the final have been hit. */
function tapsAt(at: number, u: number) {
  if (at === 3) return FINAL_BEATS.findLastIndex((b) => u >= b);
  return at < 3 ? 0 : 2;
}

/** Stop 3: the final, on a phone and on the big screen. */
export function buildFinal(builder: Builder, stop: THREE.Group) {
  const { keep, box } = builder;
  const { live, pads } = paintFinal(builder);
  // Both come up through the floor, so anything under it is cut away.
  const ground = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
  const screen = box(INK, live[0]);
  screen.scale.set(SCREEN.w, SCREEN.h, 0.7);
  screen.position.z = SCREEN.z;
  const screenSkins = screen.material as THREE.MeshBasicMaterial[];
  screenSkins.forEach((skin) => {
    skin.clippingPlanes = ground;
    skin.clipShadows = true;
  });
  const phone = box(INK, undefined, pads[0]);
  phone.position.z = PHONE.z;
  phone.scale.set(PHONE.w, PHONE.h, PHONE.d);
  stop.add(screen, phone);
  // Each tap sends a ring across the floor to the screen.
  const rings = [0, 1].map(() => {
    const m = new THREE.Mesh(
      keep(new THREE.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2)),
      keep(new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false })),
    );
    m.renderOrder = -5;
    m.position.set(0, 0.017, PHONE.z);
    stop.add(m);
    return m;
  });
  const paper = buildPaper(builder);
  stop.add(paper.mesh);
  /** Which ball of the final was hit last, and how many seconds ago. */
  let tapped = 0;
  let since = LONG_AGO;

  function show({ at, u, leg, dt, still }: Frame) {
    const tap = tapsAt(at, u);
    if (tap !== tapped) since = tap > tapped && at === 3 && !still ? 0 : LONG_AGO;
    else since += dt;
    tapped = tap;
    // Both come up on the way here, the screen first.
    const risen = (from: number, to: number) => {
      if (at > 2) return 1;
      return at === 2 ? span(leg, from, to) : 0;
    };
    const rise = risen(0.3, 0.62);
    screen.position.y = lerp(-SCREEN.h - 0.2, 0, rise);
    phone.scale.y = Math.max(0.001, PHONE.h * risen(0.5, 0.72));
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
    paper.mesh.visible = tap === 2 && since > 0;
    if (paper.mesh.visible) paper.fall(since);
  }

  return {
    show,
    /** Paper is still in the air, at stop `at`. */
    awake: (at: number) => at === 3 && since < PARTY,
  };
}
