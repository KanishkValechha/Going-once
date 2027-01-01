import type * as THREE from 'three';
import type { Spot } from '@/components/landing/story';

export type V3 = [number, number, number];
export type Size = { w: number; h: number };
/** The part of a tall screen the scene has to itself: under the logo and above the words, in pixels. */
export type Room = { top: number; bottom: number };

/** A jump: the ball and camera leave from where they were and make one flight to the new place. */
export type Flight = {
  /** From 0 to 1. It stays at 1 until the next jump. */
  t: number;
  seconds: number;
  /** The stop it left. */
  from: number;
  ball: THREE.Vector3;
  eye: THREE.Vector3;
  look: THREE.Vector3;
};

/** What every part of the court is told each time it is drawn. */
export type Frame = Spot & {
  time: number;
  dt: number;
  /** For people who ask for less motion. */
  still: boolean;
  /** The window. */
  size: Size;
  /** The canvas, which on a phone goes on behind the address bar. */
  canvas: Size;
  flight: Flight;
  /** How far the ball and camera are through the flight, eased. */
  flown: number;
};

/** How far apart the stops are. */
export const GAP = 70;
/** Sets `v` to a point given from the middle of a stop. */
export const place = (v: THREE.Vector3, p: V3, stop: number) => v.set(p[0], p[1], p[2] - stop * GAP);
