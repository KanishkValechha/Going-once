import * as THREE from 'three';
import { G, ONE } from '@/components/brand/paths';
import { ease } from '@/components/landing/kit';
import { STOPS, type Spot } from '@/components/landing/story';
import { buildAuction } from '@/components/landing/court/auction';
import { buildBall } from '@/components/landing/court/ball';
import { COURT, createBuilder, type Builder } from '@/components/landing/court/builder';
import { createCamera } from '@/components/landing/court/camera';
import { buildBlue, type Blue } from '@/components/landing/court/blue';
import { buildCode } from '@/components/landing/court/code';
import { buildFinal } from '@/components/landing/court/final';
import { GAP, type Flight, type Frame, type Room, type Size } from '@/components/landing/court/frame';
import { buildMatches } from '@/components/landing/court/matches';
import { buildShade } from '@/components/landing/court/shade';
import { buildWay } from '@/components/landing/court/way';

const COURT_LINE = '#1f5ae0';
/** Where the light comes from, seen from what it falls on. */
const TO_SUN = new THREE.Vector3(-15, 30, 15);
/** The stops with something for the ball or its neighbours to cast a shadow on, besides the floor. */
const RAISED = [1, 3, 4];

/** Milliseconds of work after which the browser gets a turn. */
const SLICE = 8;
/** Lets the browser answer a tap or a scroll between two pieces of work. Throws once the court is no longer wanted. */
function takeTurns(signal: AbortSignal) {
  let since = 0;
  return async () => {
    if (performance.now() - since > SLICE) {
      await new Promise((resolve) => setTimeout(resolve));
      since = performance.now();
    }
    signal.throwIfAborted();
  };
}

/** Stop 0: the logo in the centre circle. */
function buildStart({ paint, decal, arc, line, lines }: Builder, stop: THREE.Group) {
  const mark = paint(1024, 1024, (c) => {
    c.scale(1024 / 100, 1024 / 100);
    c.fillStyle = COURT_LINE;
    c.fill(new Path2D(G));
    c.fill(new Path2D(ONE));
  });
  stop.add(
    decal(17, 17, mark),
    lines([arc(0, 0, 10, 0, Math.PI * 2, 0.36), line(-15.5, 0, -10, 0, 0.36), line(10, 0, 15.5, 0, 0.36)]),
  );
}

/** Puts the court together on a canvas. `signal` calls it off, and then nothing is left behind. */
export async function createScene(
  element: HTMLCanvasElement,
  fonts: { display: string; body: string },
  code: boolean[][],
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, stencil: true });
  const builder = createBuilder(renderer, fonts);
  const dispose = () => {
    builder.dispose();
    renderer.dispose();
  };
  try {
    return { ...(await buildScene(renderer, builder, code, signal)), dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

/** Builds it a piece at a time, so the page can be scrolled meanwhile. */
async function buildScene(renderer: THREE.WebGLRenderer, builder: Builder, code: boolean[][], signal: AbortSignal) {
  const breathe = takeTurns(signal);
  renderer.setClearColor(COURT);
  renderer.autoClear = false;
  renderer.localClippingEnabled = true;
  // Asking whether a program is all right means waiting for it, in the frame that first draws with it.
  renderer.debug.checkShaderErrors = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(COURT, 45, 120);
  scene.fog = fog;

  const sun = builder.keep(new THREE.DirectionalLight('#fff', 1));
  sun.castShadow = true;
  // Just around the tops of the boxes at any stop, as the light sees them.
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -13.5, right: 13.5, bottom: -10.5, top: 16.5, far: 90 });
  scene.add(sun, sun.target);

  const layBlue = buildBlue(builder, scene);
  await breathe();
  const way = buildWay(builder, scene);
  await breathe();
  const ball = buildBall(builder, scene);
  const stops = Array.from({ length: STOPS }, (_, i) => {
    const stop = new THREE.Group();
    stop.position.z = -i * GAP;
    scene.add(stop);
    return stop;
  });
  buildStart(builder, stops[0]);
  await breathe();
  const auction = buildAuction(builder, stops[1]);
  await breathe();
  const matches = buildMatches(builder, stops[2]);
  await breathe();
  const final = buildFinal(builder, stops[3]);
  await breathe();
  const link = buildCode(builder, stops[4], code);
  buildShade(builder, scene, TO_SUN);
  const { camera, look, aim } = createCamera();

  let size: Size = { w: 1, h: 1 };
  let canvas: Size = { w: 1, h: 1 };
  /** The stop that was drawn last. */
  let stopNow = 0;
  const flight: Flight = {
    t: 1,
    seconds: 1,
    from: 0,
    ball: new THREE.Vector3(),
    eye: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };

  function render(spot: Spot, time: number, dt: number, still: boolean, room: Room, blue: Blue) {
    const { at } = spot;
    stopNow = at;
    flight.t = still ? 1 : Math.min(1, flight.t + dt / flight.seconds);
    const frame: Frame = { ...spot, time, dt, still, size, canvas, flight, flown: ease(flight.t) };
    // A jump over several stops leaves out what it passes, so nothing half seen hangs over the words it is going to.
    const [near, far] = [Math.min(flight.from, at), Math.max(flight.from, at)];
    // Those further down the page are lost in the haze.
    const seen = at + (spot.leg > 0 ? 2 : 1);
    stops.forEach((stop, i) => (stop.visible = flight.t === 1 ? i >= at - 1 && i <= seen : i <= near || i >= far));

    [ball, way, auction, matches, final, link].forEach((part) => part.show(frame));
    aim(frame, room);

    const reach = camera.position.distanceTo(look);
    fog.near = reach + 24;
    fog.far = reach + 56;
    const nearest = Math.round(-look.z / GAP);
    sun.target.position.set(0, 0, -nearest * GAP);
    sun.position.copy(sun.target.position).add(TO_SUN);
    renderer.shadowMap.needsUpdate = RAISED.includes(nearest);
    const { left, top, right, bottom } = layBlue(blue, canvas);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    renderer.setScissor(left, canvas.h - bottom, right - left, bottom - top);
    renderer.render(scene, camera);
  }

  function resize(now: Size, behind: Size) {
    size = now;
    const ratio = Math.min(window.devicePixelRatio, 2);
    if (canvas.w === behind.w && canvas.h === behind.h && renderer.getPixelRatio() === ratio) return;
    canvas = behind;
    renderer.setPixelRatio(ratio);
    renderer.setSize(canvas.w, canvas.h, false);
  }

  /**
   * Sends every picture and program to the graphics card now, a piece at a time, or the first scroll past each stop would
   * stutter while it waits for them.
   */
  async function warmUp() {
    // The size doesn't matter for that, and a small picture is drawn at once.
    resize({ w: 100, h: 200 }, { w: 100, h: 200 });
    renderer.compile(scene, camera);
    for (const picture of builder.pictures()) {
      renderer.initTexture(picture);
      await breathe();
    }
    const room = { top: 0, bottom: canvas.h };
    const blue = { top: { solid: 0, gone: 1 }, below: null, beside: null };
    for (let at = STOPS - 1; at >= 0; at--) {
      render({ at, u: 0, leg: 0 }, 0, 0, false, room, blue);
      await breathe();
    }
  }
  await warmUp();

  return {
    render,
    setSport: matches.setSport,
    /** Call just before drawing a place the page has jumped to. */
    fly(seconds: number) {
      flight.ball.copy(ball.position);
      flight.eye.copy(camera.position);
      flight.look.copy(look);
      flight.from = stopNow;
      flight.seconds = seconds;
      flight.t = 0;
    },
    /** Something is still moving on its own, so the next frame will differ from this one. */
    awake: () => ball.awake(stopNow) || final.awake(stopNow) || flight.t < 1,
    /** How much of a jump is behind it, from 0 to 1. */
    flown: () => flight.t,
    kick: ball.kick,
    resize,
  };
}
