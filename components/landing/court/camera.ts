import * as THREE from 'three';
import { clamp, ease, lerp, span } from '@/components/landing/kit';
import { DRAWN, gameAt } from '@/components/landing/story';
import { place, type Frame, type Room, type Size, type V3 } from '@/components/landing/court/frame';

/** `back` steps the camera away, for scenes too wide to fit. `tall` is a scene's height as a share of its width. */
type View = { from: V3; look: V3; back?: number; tall: number };

/** Beside the words on a small screen, the wide scenes step back to leave them room. */
const isSmall = (size: Size) => size.w > size.h && size.w < 760;

/** Where the camera stands for each sport. */
const SIDE = [-9, -8, -7, 3];
function matchesView(u: number, size: Size): View {
  const { index, f } = gameAt(u);
  const drawn = span(f, 0, DRAWN);
  const x = lerp(SIDE[Math.max(0, index - 1)], SIDE[index], drawn) + f * 1.5;
  // How much of each is in view while cricket, football, basketball and the visitor's own sport are on.
  const goal = [0, drawn, 1 - drawn, 0][index];
  const own = [0, 0, 0, drawn][index];
  const round = [1, 1 - drawn, 0, drawn][index];

  let back = 1.1;
  if (isSmall(size)) back = size.w < 466 ? 1.5 : 1.3;
  // Close to square there is width to spare but little height, so the camera stays lower.
  const square = size.w <= size.h && size.w > size.h * 0.8;
  // The cricket oval is taller on screen than the other courts, and so is the visitor's own, seen from higher up.
  let tall = index === 0 ? 0.66 : 0.6;
  if (square) tall = size.h <= 420 ? lerp(0.46, 0.56, round) : lerp(0.52, 0.6, round);
  return {
    // The visitor's own court is a name to read, so the camera looks down on it more.
    from: [x, lerp(square ? 13 : 19, 25, own), lerp(27, 22, own)],
    look: [0.7, 1.2, 0.9 * own],
    // The football goal stands behind its line, so that court needs a little more room.
    back: back + 0.12 * goal,
    tall,
  };
}
function viewAt(at: number, u: number, size: Size): View {
  if (at === 0) return { from: [-1.5, 3.4, 13.5], look: [0, 2.5, 0], back: isSmall(size) ? 1.2 : 1, tall: 0.62 };
  if (at === 1)
    return { from: [lerp(-5, 5, u), lerp(17, 20, u), 27], look: [lerp(0.6, 0, u), 0, 3.2], back: 1.02, tall: 0.7 };
  if (at === 2) return matchesView(u, size);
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

/** The camera, which stands somewhere else at each stop and moves with the ball between them. */
export function createCamera() {
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const from = new THREE.Vector3();
  const look = new THREE.Vector3();
  const other = new THREE.Vector3();

  /** Points it at the stop, or part of the way to the next one. */
  function aim({ at, u, leg, size, canvas, flight, flown }: Frame, room: Room) {
    const wide = size.w / size.h;
    const v = viewAt(at, u, size);
    place(from, v.from, at);
    place(look, v.look, at);
    let hero = at === 0 ? 1 : 0;
    let away = v.back ?? 1;
    let tall = v.tall;
    if (leg > 0) {
      const next = viewAt(at + 1, 0, size);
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
    camera.lookAt(look);
    camera.aspect = wide;
    if (wide > 1) {
      camera.zoom = 1;
      // The bid rushes past the heading on the way in, so the court moves over to give it room.
      const aside = at === 0 ? Math.sin(leg * Math.PI) * 0.05 : 0;
      camera.setViewOffset(size.w, size.h, -size.w * (lerp(0.225, 0.2, hero) + aside), 0, canvas.w, canvas.h);
    } else {
      camera.zoom = clamp((room.bottom - room.top) / (tall * size.w), 0.18, 1);
      // The columns stand on the floor, so to look centered they sit a little above the middle.
      let low = 0;
      if (at === 2) low = leg;
      if (at === 3) low = 1 - leg;
      const middle = lerp(room.top, room.bottom, 0.55 - low * 0.03);
      camera.setViewOffset(size.w, size.h, 0, size.h / 2 - middle, canvas.w, canvas.h);
    }
  }

  return { camera, look, aim };
}
