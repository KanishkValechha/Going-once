import * as THREE from 'three';
import { TEAMS, span } from '@/components/landing/kit';
import { STOPS } from '@/components/landing/story';
import type { Builder } from '@/components/landing/court/builder';
import { GAP, type Frame } from '@/components/landing/court/frame';

const [royals, hawks, strikers] = TEAMS;

/** The draw, painted along the way to the semifinal and again, with Royals through, on the way to the final. */
function buildDraw({ paint, type, decal }: Builder, decided: boolean) {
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
  const m = decal(22, 30, map);
  m.renderOrder = -4;
  m.position.z = -(decided ? 2.5 : 1.5) * GAP;
  return m;
}

/** What is painted on the floor between the stops. */
export function buildWay(builder: Builder, scene: THREE.Scene) {
  const { flat, line } = builder;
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
  const draws = [false, true].map((decided) => buildDraw(builder, decided));
  scene.add(...draws);

  function show({ at, leg, flight, flown }: Frame) {
    const [near, far] = [Math.min(flight.from, at), Math.max(flight.from, at)];
    const cruising = flight.t < 1 && Math.abs(flight.look.z - -at * GAP) > GAP / 2 ? Math.sin(flown * Math.PI) : 0;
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
  }

  return { show };
}
