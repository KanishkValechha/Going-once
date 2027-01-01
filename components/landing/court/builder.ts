import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const COURT = '#0f4cd6';
export const INK = '#0a1b3d';
export const BALL = '#ddf247';
const LINE = 0.3;

export type Builder = ReturnType<typeof createBuilder>;

/** Makes the painted lines, words and boxes the court is put together from, and clears them all away at the end. */
export function createBuilder(
  renderer: THREE.WebGLRenderer,
  { display: fontFamily, body }: { display: string; body: string },
) {
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  const flat = (color: string, extra: THREE.MeshBasicMaterialParameters = {}) =>
    keep(new THREE.MeshBasicMaterial({ color, ...extra }));
  const white = flat('#fff');
  const unit = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const lidShade = keep(new THREE.ShadowMaterial({ color: INK, opacity: 0.32 }));

  /** Marks how far along a painted line each corner is, and the least of it that is shown. Any shorter reads as a dot. */
  function stroke(geometry: THREE.BufferGeometry, alongAt: (corner: number) => number, length: number, w: number) {
    const corners = Array.from({ length: geometry.attributes.position.count }, (_, i) => [
      alongAt(i),
      (w * 2) / length,
    ]);
    return geometry.setAttribute('stroke', new THREE.Float32BufferAttribute(corners.flat(), 2));
  }
  function line(x1: number, z1: number, x2: number, z2: number, w = LINE) {
    const length = Math.hypot(x2 - x1, z2 - z1) + w;
    const geometry = new THREE.PlaneGeometry(length, w).rotateX(-Math.PI / 2);
    geometry.rotateY(-Math.atan2(z2 - z1, x2 - x1)).translate((x1 + x2) / 2, 0.015, (z1 + z2) / 2);
    return stroke(geometry, (i) => i % 2, length, w);
  }
  function arc(cx: number, cz: number, r: number, from = 0, sweep = Math.PI * 2, w = LINE) {
    const steps = Math.ceil((96 * sweep) / (Math.PI * 2));
    const geometry = new THREE.RingGeometry(r - w / 2, r + w / 2, steps, 1, from, sweep).rotateX(-Math.PI / 2);
    return stroke(geometry.translate(cx, 0.016, cz), (i) => (i % (steps + 1)) / steps, r * sweep, w);
  }
  const rect = (x: number, z: number) => [
    line(-x, -z, x, -z),
    line(x, -z, x, z),
    line(x, z, -x, z),
    line(-x, z, -x, -z),
  ];
  /** Several shapes as one, so they take one draw. */
  function join(shapes: THREE.BufferGeometry[]) {
    const joined = keep(mergeGeometries(shapes));
    shapes.forEach((shape) => shape.dispose());
    return joined;
  }
  /** Lines painted on the floor, which can all be drawn on from one end. */
  function lines(strokes: THREE.BufferGeometry[], extra: THREE.MeshBasicMaterialParameters = {}) {
    const drawn = { value: 1 };
    // Paint lies on a floor that isn't there, and never hides what stands on it.
    const material = flat('#fff', { depthWrite: false, ...extra });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.drawn = drawn;
      shader.vertexShader = shader.vertexShader.replace(
        'void main() {',
        'attribute vec2 stroke; varying vec2 vStroke;\nvoid main() { vStroke = stroke;',
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        'void main() {',
        'uniform float drawn; varying vec2 vStroke;\nvoid main() { if (vStroke.x > drawn || vStroke.y >= drawn) discard;',
      );
    };
    const mesh = new THREE.Mesh(join(strokes), material);
    mesh.renderOrder = -5;
    const grow = (g: number) => {
      drawn.value = g;
      mesh.visible = g > 0;
    };
    return Object.assign(mesh, { grow });
  }

  function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    const c = el.getContext('2d')!;
    c.textBaseline = 'alphabetic';
    draw(c, w, h);
    const t = keep(new THREE.CanvasTexture(el));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    // The graphics card has its own copy now. Together these canvases take some 70 MB, which is a lot for a phone.
    t.onUpdate = () => (el.width = 0);
    return t;
  }
  function type(
    c: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    max: number,
    stretch = '',
  ) {
    const set = (px: number) => (c.font = `900 ${stretch} ${px}px ${fontFamily}`);
    set(size);
    const fits = (size * max) / c.measureText(text).width;
    // Down in steps of two, because the pictures were drawn to those sizes.
    if (fits < size) set(size - 2 * Math.ceil((size - fits) / 2));
    c.fillText(text, x, y);
  }
  const floorText = (text: string, color: string, stretch = '') =>
    paint(1024, 384, (c, w, h) => {
      c.fillStyle = color;
      c.textAlign = 'center';
      type(c, text, w / 2, h * 0.84, 360, w - 20, stretch);
    });
  function decal(w: number, d: number, map: THREE.Texture) {
    const m = new THREE.Mesh(unit, keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })));
    m.scale.set(w, 1, d);
    m.position.y = 0.02;
    return m;
  }

  /** Sets a team name in the text face. A long name is set smaller, not squeezed. */
  function fit(c: CanvasRenderingContext2D, name: string, size: number, max: number) {
    c.font = `900 ${size}px ${body}`;
    c.font = `900 ${Math.min(size, Math.floor((size * max) / c.measureText(name).width))}px ${body}`;
  }

  const cube = keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  /**
   * A box shaded flat, so it sits with the painted floor. All its faces take one draw, and `pictured` one more. In the
   * order of `BoxGeometry`: right, left, top, bottom, front, back.
   */
  function shaded(faces: string[], pictured = -1) {
    const geometry = keep(cube.clone());
    const colors = faces.flatMap((face) => Array.from({ length: 4 }, () => new THREE.Color(face).toArray()).flat());
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const corners = Array.from(geometry.index!.array);
    const picture = pictured < 0 ? [] : corners.splice(pictured * 6, 6);
    geometry.setIndex([...corners, ...picture]);
    geometry.clearGroups();
    geometry.addGroup(0, corners.length, 0);
    if (picture.length) geometry.addGroup(corners.length, picture.length, 1);
    return geometry;
  }
  /** A box with a picture on its front or its top. */
  function box(color: string, picture?: { on: 'front' | 'top'; map: THREE.Texture }) {
    const mix = (k: number) => `#${new THREE.Color(color).lerp(new THREE.Color(INK), k).getHexString()}`;
    const side = mix(0.34);
    const pictured = picture ? { front: 4, top: 2 }[picture.on] : -1;
    const skin = keep(new THREE.MeshBasicMaterial({ map: picture?.map }));
    const paint = flat('#fff', { vertexColors: true });
    const m = new THREE.Mesh(shaded([side, side, color, side, mix(0.16), side], pictured), [paint, skin]);
    m.castShadow = true;
    const catcher = new THREE.Mesh(unit, lidShade);
    catcher.position.y = 1.004;
    catcher.renderOrder = 6;
    catcher.receiveShadow = true;
    m.add(catcher);
    /** Changes the picture. */
    const wear = (map: THREE.Texture) => (skin.map = map);
    return Object.assign(m, { wear });
  }

  return {
    fontFamily,
    body,
    keep,
    flat,
    white,
    unit,
    cube,
    shaded,
    line,
    arc,
    rect,
    lines,
    join,
    paint,
    type,
    fit,
    floorText,
    decal,
    box,
    /** Every picture painted so far. */
    pictures: () => disposables.filter((d) => d instanceof THREE.Texture),
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
