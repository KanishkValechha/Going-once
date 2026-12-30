import * as THREE from 'three';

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
  // Paint lies on a floor that never writes depth, so the two can't flicker.
  const paintwork = flat('#fff', { depthWrite: false });
  const unit = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const strip = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0));
  const lidShade = keep(new THREE.ShadowMaterial({ color: INK, opacity: 0.32 }));

  /** A painted line that can be drawn on from one end. */
  function line(x1: number, z1: number, x2: number, z2: number, w = LINE) {
    const m = new THREE.Mesh(strip, paintwork);
    m.renderOrder = -5;
    const len = Math.hypot(x2 - x1, z2 - z1) + w;
    m.position.set(x1 - ((x2 - x1) / len) * (w / 2), 0.015, z1 - ((z2 - z1) / len) * (w / 2));
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.scale.set(len, 1, w);
    m.userData.grow = (g: number) => {
      m.scale.x = Math.max(0.0001, len * g);
      // Any shorter and it reads as a stray dot.
      m.visible = len * g > w * 2;
    };
    return m;
  }
  function arc(cx: number, cz: number, r: number, from = 0, sweep = Math.PI * 2, w = LINE) {
    const steps = 96;
    const geo = keep(new THREE.RingGeometry(r - w / 2, r + w / 2, steps, 1, from, sweep).rotateX(-Math.PI / 2));
    const m = new THREE.Mesh(geo, paintwork);
    m.renderOrder = -5;
    m.position.set(cx, 0.016, cz);
    m.userData.grow = (g: number) => {
      geo.setDrawRange(0, Math.round(steps * g) * 6);
      m.visible = r * sweep * g > w * 2;
    };
    return m;
  }
  const rect = (x: number, z: number) => [
    line(-x, -z, x, -z),
    line(x, -z, x, z),
    line(x, z, -x, z),
    line(-x, z, -x, -z),
  ];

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
    let px = size;
    do {
      c.font = `900 ${stretch} ${px}px ${fontFamily}`;
      px -= 2;
    } while (c.measureText(text).width > max && px > 10);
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
  /** A box, shaded flat so it sits with the painted floor. */
  function box(color: string, front?: THREE.Texture, top?: THREE.Texture) {
    const mix = (k: number) => flat(`#${new THREE.Color(color).lerp(new THREE.Color(INK), k).getHexString()}`);
    const side = mix(0.34);
    const face = front ? keep(new THREE.MeshBasicMaterial({ map: front })) : mix(0.16);
    const lid = top ? keep(new THREE.MeshBasicMaterial({ map: top })) : flat(color);
    const m = new THREE.Mesh(cube, [side, side, lid, side, face, side]);
    m.castShadow = true;
    const catcher = new THREE.Mesh(unit, lidShade);
    catcher.position.y = 1.004;
    catcher.renderOrder = 6;
    catcher.receiveShadow = true;
    m.add(catcher);
    return m;
  }

  return {
    fontFamily,
    body,
    keep,
    flat,
    white,
    unit,
    cube,
    line,
    arc,
    rect,
    paint,
    type,
    fit,
    floorText,
    decal,
    box,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
