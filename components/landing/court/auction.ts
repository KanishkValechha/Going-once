import * as THREE from 'three';
import { TEAMS, clamp, lerp, money, span } from '@/components/landing/kit';
import { BEATS, BIDS, BOUNCE, HOP, LAST_BID, SOLD, beatAt } from '@/components/landing/story';
import { BALL, type Builder } from '@/components/landing/court/builder';
import type { Frame, V3 } from '@/components/landing/court/frame';

const SLAB = { w: 5.8, d: 7.6 };
const slabAt = (i: number): V3 => [(i - 1) * 6.35, 0, -0.9];
const SLAB_HEIGHT = 1;
/** How far the leading slab rises. */
const LIFT = 1.1;

export function auctionBall(u: number): V3 {
  const beat = Math.min(beatAt(u), LAST_BID);
  // Lands on the empty half of the slab, behind the letters.
  const spotOn = (team: number) => slabAt(team)[0] + 0.4;
  const x = spotOn(BIDS[beat].team);
  const y = SLAB_HEIGHT + LIFT + 1;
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

/** The step of the auction that is painted. -1 before the first bid. */
function beatOn({ at, u, leg }: Frame) {
  if (at === 1) return beatAt(u);
  if (at > 1) return SOLD;
  // The first bid is up as the ball comes in to land on it.
  return leg > 0.7 ? 0 : -1;
}

/** Stop 1: a slab for each team, with the bid and the call painted in front of them. */
export function buildAuction({ paint, type, fit, floorText, decal, box }: Builder, stop: THREE.Group) {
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
    stop.add(m);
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
  stop.add(price, call);

  function show(frame: Frame) {
    const { at, leg, dt, still, size } = frame;
    const beat = beatOn(frame);
    const leader = beat < 0 ? -1 : BIDS[Math.min(beat, LAST_BID)].team;
    const tight = size.w > size.h ? size.w < 600 : size.h < 500 || size.w < 350;
    const tops = tight ? (bareLids ??= TEAMS.map((t) => lid(t, true))) : lids;
    slabs.forEach((s, i) => {
      const skin = (s.material as THREE.MeshBasicMaterial[])[2];
      if (skin.map !== tops[i]) skin.map = tops[i];
      const want = SLAB_HEIGHT + (i === leader ? LIFT : 0);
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
  }

  return { show };
}
