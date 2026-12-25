import * as THREE from 'three';
import { G, ONE } from '@/components/brand/paths';
import { ease } from '@/components/landing/kit';
import { STOPS, type Spot } from '@/components/landing/story';
import { buildAuction } from '@/components/landing/court/auction';
import { buildBall } from '@/components/landing/court/ball';
import { COURT, createBuilder, type Builder } from '@/components/landing/court/builder';
import { createCamera } from '@/components/landing/court/camera';
import { buildCode } from '@/components/landing/court/code';
import { buildFinal } from '@/components/landing/court/final';
import { GAP, type Flight, type Frame, type Room } from '@/components/landing/court/frame';
import { buildMatches } from '@/components/landing/court/matches';
import { buildWay } from '@/components/landing/court/way';

const COURT_LINE = '#1f5ae0';
const SHADE = '#0a349b';

function buildFloor({ keep, flat, unit }: Builder, scene: THREE.Scene) {
  const floor = new THREE.Mesh(unit, flat(COURT, { depthWrite: false }));
  floor.renderOrder = -10;
  floor.scale.set(600, 1, 900);
  floor.position.z = -150;
  const shadows = new THREE.Mesh(unit, keep(new THREE.ShadowMaterial({ color: SHADE, opacity: 0.8 })));
  shadows.scale.copy(floor.scale);
  shadows.position.set(0, 0.03, -150);
  shadows.receiveShadow = true;
  shadows.renderOrder = 5;
  scene.add(floor, shadows);
}

/** Stop 0: the logo in the centre circle. */
function buildStart({ paint, decal, arc, line }: Builder, stop: THREE.Group) {
  const mark = paint(1024, 1024, (c) => {
    c.scale(1024 / 100, 1024 / 100);
    c.fillStyle = COURT_LINE;
    c.fill(new Path2D(G));
    c.fill(new Path2D(ONE));
  });
  stop.add(
    decal(17, 17, mark),
    arc(0, 0, 10, 0, Math.PI * 2, 0.36),
    line(-15.5, 0, -10, 0, 0.36),
    line(10, 0, 15.5, 0, 0.36),
  );
}

export function createScene(canvas: HTMLCanvasElement, fonts: { display: string; body: string }, code: boolean[][]) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(COURT);
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(COURT, 45, 120);
  scene.fog = fog;

  const sun = new THREE.DirectionalLight('#fff', 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -26;
  sun.shadow.camera.right = sun.shadow.camera.top = 26;
  sun.shadow.camera.far = 90;
  scene.add(sun, sun.target);

  const builder = createBuilder(renderer, fonts);
  buildFloor(builder, scene);
  const way = buildWay(builder, scene);
  const ball = buildBall(builder, scene);
  const stops = Array.from({ length: STOPS }, (_, i) => {
    const stop = new THREE.Group();
    stop.position.z = -i * GAP;
    scene.add(stop);
    return stop;
  });
  buildStart(builder, stops[0]);
  const auction = buildAuction(builder, stops[1]);
  const matches = buildMatches(builder, stops[2]);
  const final = buildFinal(builder, stops[3]);
  const link = buildCode(builder, stops[4], code);
  const { camera, look, aim } = createCamera();

  let size = { w: 1, h: 1 };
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

  function render(spot: Spot, time: number, dt: number, still: boolean, room: Room) {
    const { at } = spot;
    stopNow = at;
    flight.t = still ? 1 : Math.min(1, flight.t + dt / flight.seconds);
    const frame: Frame = { ...spot, time, dt, still, size, flight, flown: ease(flight.t) };
    // A jump over several stops leaves out what it passes, so nothing half seen hangs over the words it is going to.
    const [near, far] = [Math.min(flight.from, at), Math.max(flight.from, at)];
    stops.forEach((stop, i) => (stop.visible = flight.t === 1 || i <= near || i >= far));

    [ball, way, auction, matches, final, link].forEach((part) => part.show(frame));
    aim(frame, room);

    const reach = camera.position.distanceTo(look);
    fog.near = reach + 24;
    fog.far = reach + 56;
    sun.target.position.set(0, 0, look.z);
    sun.position.set(-15, 30, look.z + 15);
    renderer.render(scene, camera);
  }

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
    resize(w: number, h: number) {
      size = { w, h };
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h, false);
    },
    dispose() {
      sun.dispose();
      builder.dispose();
      renderer.dispose();
    },
  };
}
