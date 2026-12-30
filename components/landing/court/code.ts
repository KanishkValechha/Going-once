import * as THREE from 'three';
import { clamp, lerp } from '@/components/landing/kit';
import { INK, type Builder } from '@/components/landing/court/builder';
import type { Frame } from '@/components/landing/court/frame';

/** Blocks settle almost flat, so a phone camera can read them. */
const REST = 0.07;

/** How far the blocks have come up, from the middle out. */
function waveAt({ at, u, leg }: Frame) {
  if (at < 3) return 0;
  return at === 3 ? leg * 0.7 : lerp(0.7, 2.6, clamp(u * 5));
}
/** How tall a block is as the wave passes, with `k` from 0 to 1. */
function heightAt(k: number) {
  if (k === 0) return 0.001;
  return k < 1 ? Math.sin(k * Math.PI) * 3.4 + k * REST : REST;
}

/** Stop 4: a QR code that opens this page, in blocks. */
export function buildCode({ keep, flat, cube, box }: Builder, stop: THREE.Group, code: boolean[][]) {
  const n = code.length;
  const cell = 14 / n;
  // A code needs a border four blocks wide.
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
  const blocks = keep(
    new THREE.InstancedMesh(cube, [inkSide, inkSide, inkTop, inkSide, inkFront, inkSide], cells.length),
  );
  blocks.castShadow = true;
  blocks.frustumCulled = false;
  stop.add(plate, blocks);

  const matrix = new THREE.Matrix4();
  let drawnWave = -1;
  function show(frame: Frame) {
    const wave = waveAt(frame);
    if (wave === drawnWave) return;
    drawnWave = wave;
    cells.forEach((q, i) => {
      const h = heightAt(clamp(wave * 1.3 - q.far));
      matrix.makeScale(cell * 1.01, h, cell * 1.01).setPosition(q.x, 0.5, q.z);
      blocks.setMatrixAt(i, matrix);
    });
    blocks.instanceMatrix.needsUpdate = true;
  }

  return { show };
}
