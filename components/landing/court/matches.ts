import * as THREE from 'three';
import { clamp, ease, lerp, span } from '@/components/landing/kit';
import { DRAWN, EXAMPLES, GAMES, SCORES, gameAt, played, type Game } from '@/components/landing/story';
import { COURT, type Builder } from '@/components/landing/court/builder';
import type { Frame, V3 } from '@/components/landing/court/frame';

const WICKET = 5.3;
/** The pitch runs away from the camera at an angle, so the three stumps at each end stand apart. */
const PITCH = 0.75;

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
export function matchBall(u: number): V3 {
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

type Court = {
  /** Painted first, and the markings inside it after that. */
  outline: THREE.BufferGeometry[];
  marks: THREE.BufferGeometry[];
  props: THREE.Object3D[];
  turn?: number;
};

/** What is painted for each sport and what stands on it. The far stumps come apart, because the ball hits them. */
function buildCourts({ keep, flat, white, cube, shaded, line, arc, rect, join, paint }: Builder) {
  const mesh = paint(512, 256, (c, w, h) => {
    c.strokeStyle = 'rgba(255,255,255,.75)';
    c.lineWidth = 3;
    for (let x = 0; x <= w; x += 32) c.strokeRect(x, -5, 0.1, h + 10);
    for (let y = 0; y <= h; y += 32) c.strokeRect(-5, y, w + 10, 0.1);
  });
  const net = (w: number, h: number) => {
    const m = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)),
      keep(
        new THREE.MeshBasicMaterial({
          map: mesh,
          transparent: true,
          side: THREE.DoubleSide,
          forceSinglePass: true,
          depthWrite: false,
        }),
      ),
    );
    return m;
  };
  const rod = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    cube.clone().scale(w, h, d).translate(x, y, z);
  /** White parts that stand still, as one. */
  const stand = (...parts: THREE.BufferGeometry[]) => {
    const m = new THREE.Mesh(join(parts), white);
    m.castShadow = true;
    return m;
  };
  const stumps = [-0.62, 0, 0.62].map((z) => rod(0.2, 2.8, 0.2, 0, 0, z)).concat(rod(0.22, 0.18, 1.6, 0, 0, 0));
  const nearStumps = stand(...stumps.map((s, i) => s.clone().translate(-WICKET, i === 3 ? 2.8 : 0, 0)));
  // These come apart when the ball hits them.
  const farStumps = stumps.map((s) => stand(s));

  const goalNet = net(6.6, 3.6);
  goalNet.rotation.y = Math.PI / 2;
  goalNet.position.set(14.2, 0, 0);
  const ring = new THREE.TorusGeometry(1.15, 0.13, 12, 48).rotateX(Math.PI / 2).translate(9.6, 5.4, 0);
  const board = rod(0.2, 3, 4.6, 11.1, 4.9, 0);
  const target = new THREE.Mesh(keep(rod(0.05, 1.3, 1.7, 10.98, 5.4, 0)), flat(COURT));

  // A plus sign for the ball to land on, and the visitor's own sport painted in front of it.
  const PLUS = 1.1;
  const pale = '#a9c0f5';
  const arm = shaded([pale, pale, '#fff', pale, '#d3dffb', pale]);
  const armPaint = flat('#fff', { vertexColors: true });
  const plus = [
    [5.4, 1.7],
    [1.7, 5.4],
  ].map(([w, d]) => {
    const m = new THREE.Mesh(arm, armPaint);
    m.scale.set(w, PLUS, d);
    m.position.set(0, 0, -2.9);
    m.castShadow = true;
    return m;
  });
  const courts: Record<Game, Court> = {
    cricket: {
      outline: [arc(0, 0, 11.6)],
      marks: [
        ...Array.from({ length: 14 }, (_, i) => arc(0, 0, 8.4, (i * Math.PI) / 7, 0.26)),
        ...rect(6.3, 1.6),
        line(-4.2, -2.3, -4.2, 2.3),
        line(4.2, -2.3, 4.2, 2.3),
      ],
      props: [nearStumps, ...farStumps],
      turn: PITCH,
    },
    football: {
      outline: rect(12, 8),
      marks: [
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
      props: [
        stand(rod(0.3, 3.8, 0.3, 12, 0, -3.3), rod(0.3, 3.8, 0.3, 12, 0, 3.3), rod(0.3, 0.3, 6.9, 12, 3.6, 0)),
        goalNet,
      ],
    },
    basketball: {
      outline: rect(12, 7),
      marks: [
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
      props: [stand(rod(0.36, 5.6, 0.36, 12.6, 0, 0), rod(1.6, 0.26, 0.26, 11.1, 5.4, 0), board, ring), target],
    },
    custom: { outline: rect(12, 8.4), marks: [], props: plus },
  };
  return { courts, farStumps };
}

/** A sport and its rule, painted on the floor in front of the plus: some examples, and then what the visitor plays. */
function buildName({ paint, type, decal }: Builder) {
  const [width, height] = [1536, 576];
  function write(c: CanvasRenderingContext2D, name: string, rule: string) {
    c.clearRect(0, 0, width, height);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    // Capitals, like every other floor stamp. The display face's C, S, U and W look the same in both cases.
    type(c, name.toUpperCase(), width / 2, 310, 330, width - 24, name.length > 9 ? 'condensed' : '');
    c.fillStyle = '#c5d7fb';
    type(c, rule.toUpperCase(), width / 2, 480, 130, width - 24, 'semi-expanded');
  }
  // All painted beforehand: sending a new picture to the graphics card in the middle of a scroll holds it up.
  const examples = EXAMPLES.map(({ name, rule }) => paint(width, height, (c) => write(c, name, rule)));
  const own = paint(width, height, () => {});
  // It is painted again for every name, so it keeps its canvas.
  own.onUpdate = null;
  const sign = decal(22, 8.25, own);
  sign.position.z = 4.6;
  let typed = '';
  return {
    sign,
    showExample(index: number) {
      if (!typed) sign.material.map = examples[index];
    },
    /** What the visitor plays. With nothing typed the court shows examples. */
    setSport(name: string) {
      typed = name;
      if (!typed) return;
      write((own.image as HTMLCanvasElement).getContext('2d')!, typed, 'Your rules');
      own.needsUpdate = true;
      sign.material.map = own;
    },
  };
}

/** Stop 2: every sport on one court. */
export function buildMatches(builder: Builder, stop: THREE.Group) {
  const { courts, farStumps } = buildCourts(builder);
  const { sign, showExample, setSport } = buildName(builder);
  stop.add(sign);
  const games = GAMES.map((name) => {
    const { outline, marks, props, turn = 0 } = courts[name];
    const court = {
      outline: builder.lines(outline),
      marks: marks.length ? builder.lines(marks) : null,
      props: new THREE.Group().add(...props),
    };
    const parts = [court.outline, court.props, ...(court.marks ? [court.marks] : [])];
    parts.forEach((part) => (part.rotation.y = turn));
    stop.add(...parts);
    return court;
  });

  function show({ at, u, leg, size, flown }: Frame) {
    const { index: game, f } = at < 2 ? { index: 0, f: at === 1 ? span(leg, 0.2, 0.62) : 0 } : gameAt(at > 2 ? 1 : u);
    const own = GAMES.length - 1;
    games.forEach(({ outline, marks, props }, i) => {
      let grow = 0;
      if (i === game) {
        const drawnOn = i === 0 ? 1 : span(f, 0, DRAWN);
        grow = (at < 2 ? f : drawnOn) * flown;
      }
      // One court is still leaving as the next one is drawn, so the floor is never bare.
      let out = 1;
      let inside = 1;
      if (at === 2 && i === game && i < own) {
        out = 1 - span(f, 0.9, 1) * 0.5;
        inside = 1 - span(f, 0.88, 1);
      }
      if (at === 2 && i === game - 1 && flown === 1) {
        grow = 0.5 * (1 - span(f, 0, 0.09));
        inside = 0;
      }
      // The outline goes down first, then the markings inside it. The markings also leave first.
      const edge = at === 2 && i === game && i > 0 ? Math.max(grow, span(f, -0.12, DRAWN * 0.6) * flown) : grow;
      outline.grow(edge * out);
      marks?.grow(grow * inside * out);
      props.scale.y = Math.max(0.0001, grow * out);
      props.visible = grow * out > 0.001;
      if (i === own) {
        showExample(
          clamp(Math.floor(played(at === 2 && i === game ? f : 0) * EXAMPLES.length), 0, EXAMPLES.length - 1),
        );
        sign.visible = grow > 0;
        // On a tall screen the letters would run into the edge on the way out.
        sign.material.opacity = at === 2 && size.w < size.h ? grow * (1 - span(leg, 0.14, 0.34)) : grow;
      }
    });
    // The far stumps go flying once the ball reaches them.
    const hit = GAMES[game] === 'cricket' && at === 2 ? span(played(f), SCORES.cricket, 1) : 0;
    farStumps.forEach((s, i) => {
      s.rotation.z = -hit * [0.9, 1.3, 0.7, 2.4][i];
      s.position.x = WICKET + hit * [0.4, 0.8, 0.3, 2.6][i];
      s.position.y = (i === 3 ? 2.8 : 0) + hit * [0, 0.2, 0, 1.4][i];
    });
  }

  return { show, setSport };
}
