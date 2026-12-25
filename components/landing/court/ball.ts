import * as THREE from 'three';
import { clamp, ease, lerp } from '@/components/landing/kit';
import { auctionBall } from '@/components/landing/court/auction';
import { BALL, type Builder } from '@/components/landing/court/builder';
import { FINAL_BALL, finalBall } from '@/components/landing/court/final';
import { place, type Frame, type V3 } from '@/components/landing/court/frame';
import { matchBall } from '@/components/landing/court/matches';

/** Its size on the first screen, where it also rests on the floor at this height. */
const HERO_BALL = 1.75;

function ballAt(at: number, u: number): V3 {
  if (at === 0) return [0, HERO_BALL, 0];
  if (at === 1) return auctionBall(u);
  if (at === 2) return matchBall(u);
  if (at === 3) return finalBall(u);
  return [lerp(-12.5, -11, ease(u * 5)), 1, 8.8];
}
function sizeAt(at: number, u: number) {
  if (at === 0) return HERO_BALL;
  if (at === 2) return lerp(1, 0.8, clamp(u * 12));
  return at === 3 ? FINAL_BALL : 1;
}

/** How high it bounces on the way to the next stop. */
function bounceOn({ at, leg, size }: Frame) {
  // The first camera sits low and the auction ends on top of a slab, so a full bounce there would leave the picture.
  if (at > 1) return 5.5;
  if (at === 1) return lerp(2, 5.5, leg);
  return lerp(size.w < size.h ? 1.6 : 3, 5.5, leg);
}

const material = () =>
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
  });

/** The ball that follows the scroll down the court. */
export function buildBall({ keep }: Builder, scene: THREE.Scene) {
  const ball = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 64, 48)), keep(material()));
  ball.castShadow = true;
  const squash = new THREE.Group();
  squash.add(ball);
  scene.add(squash);

  const now = new THREE.Vector3();
  const last = new THREE.Vector3(0, HERO_BALL, 0);
  const next = new THREE.Vector3();
  const move = new THREE.Vector3();
  const axis = new THREE.Vector3();
  let line = 0;
  let idle = 0;
  let lively = 1;
  let kick = 0;
  let kickSpeed = 0;

  /** Puts `now` where the scroll wants the ball, and returns its radius there. */
  function follow(frame: Frame) {
    const { at, u, leg, size } = frame;
    place(now, ballAt(at, u), at);
    if (leg === 0) return sizeAt(at, u);
    now.lerp(place(next, ballAt(at + 1, 0), at + 1), leg);
    now.y += Math.abs(Math.sin(leg * Math.PI * 2)) * bounceOn(frame) * (1 - leg * 0.45);
    // Around the bid on the floor, not over its digits.
    if (at === 0) now.x += Math.sin(leg * Math.PI) * (size.w < size.h ? 4.5 : 5.2);
    return lerp(sizeAt(at, u), sizeAt(at + 1, 0), leg);
  }

  /** Waiting on the first screen it bounces a few times and then rests, so it never keeps moving beside the words. */
  function wait({ at, u, leg, time, dt, still }: Frame) {
    const lineNow = at + u + leg;
    idle = at > 0 || lineNow !== line || kick > 0 ? 0 : idle + dt;
    line = lineNow;
    lively = lerp(lively, idle < 3.6 ? 1 : 0, 1 - Math.exp(-dt * 3));
    if (lively < 0.002) lively = 0;
    if (at === 0 && !still) now.y += Math.abs(Math.sin(time * 2.6)) * 1.5 * lively * (1 - clamp(leg * 5));
  }

  function fly({ flight, flown }: Frame) {
    if (flight.t === 1) return;
    now.lerpVectors(flight.ball, now, flown);
    // Low enough to stay in the picture when the camera is looking down.
    now.y += Math.sin(flown * Math.PI) * 2.5;
  }

  function hop({ dt, still }: Frame) {
    if (still) kick = kickSpeed = 0;
    if (kick > 0 || kickSpeed > 0) {
      kickSpeed -= 46 * dt;
      kick = Math.max(0, kick + kickSpeed * dt);
      if (kick === 0) kickSpeed = 0;
    }
    now.y += kick;
  }

  /** Turns it the way it is going, flattens it on the floor and stretches it in the air. */
  function roll({ at, leg, dt, still }: Frame, radius: number) {
    move.subVectors(now, last);
    const flatMove = Math.hypot(move.x, move.z);
    if (flatMove > 0.0001 && flatMove < 12) {
      axis.set(move.z, 0, -move.x).normalize();
      ball.rotateOnWorldAxis(axis, flatMove / radius);
    } else if (at === 0 && !still) ball.rotateOnWorldAxis(axis.set(0.3, 1, 0.1).normalize(), dt * 0.7 * lively);
    const speed = dt > 0 ? move.y / dt : 0;
    const rest = at === 0 && leg < 0.02 ? now.y - HERO_BALL : 1;
    const pressed = still ? 0 : clamp(1 - rest / 0.35) * 0.13 * lively;
    const stretch = still ? 0 : clamp(Math.abs(speed) / 60) * 0.12;
    squash.scale.set(
      radius * (1 + pressed * 0.6 - stretch * 0.5),
      radius * (1 - pressed + stretch),
      radius * (1 + pressed * 0.6 - stretch * 0.5),
    );
    squash.position.copy(now);
    squash.position.y -= pressed * radius;
  }

  return {
    /** Where it was last drawn. */
    position: last,
    show(frame: Frame) {
      const radius = follow(frame);
      wait(frame);
      fly(frame);
      hop(frame);
      roll(frame, radius);
      last.copy(now);
    },
    kick() {
      if (kick < 0.2) kickSpeed = 21;
    },
    /** Still moving on its own, at stop `at`. */
    awake: (at: number) => (at === 0 && lively > 0) || kick > 0 || kickSpeed > 0,
  };
}
