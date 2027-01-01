import * as THREE from 'three';
import type { Builder } from '@/components/landing/court/builder';
import type { Size } from '@/components/landing/court/frame';

/** Plain blue that comes in from one side of the window: solid up to one line, and gone from the other on. */
type Fade = { solid: number; gone: number };
/** The plain blue that keeps the painted lines off the logo and the words, in pixels from the top or from the left. */
export type Blue = {
  top: Fade;
  /** Behind words below the court, on a tall screen. */
  below: Fade | null;
  /** Behind words beside it, on a wide one. `strength` is how solid it gets, from 0 to 1. */
  beside: (Fade & { strength: number }) | null;
};

/** A strip of the window that goes from clear to blue. */
function buildStrip({ keep }: Builder, scene: THREE.Scene, across: boolean) {
  const uniforms = { solid: { value: 0 }, gone: { value: 0 }, strength: { value: 1 }, size: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    // Only as wide as what is not clear, from the side the blue comes from.
    vertexShader: `uniform float solid; uniform float gone; uniform float size; varying float place;
        void main(){
          place = mix(gone, solid > gone ? size : 0.0, uv.x);
          float along = place / size * 2.0 - 1.0;
          gl_Position = vec4(${across ? 'along, position.y' : 'position.y, -along'}, 0.0, 1.0);
        }`,
    // The page's own blue, untouched by light or fog.
    fragmentShader: `uniform float solid; uniform float gone; uniform float strength; varying float place;
        void main(){
          float blue = clamp((place - gone) / (solid - gone), 0.0, 1.0);
          gl_FragColor = vec4(vec3(15.0, 76.0, 214.0) / 255.0, blue * strength);
        }`,
    side: THREE.DoubleSide,
  });
  const strip = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(material));
  strip.frustumCulled = false;
  strip.renderOrder = 100;
  scene.add(strip);

  return (fade: Fade | null, size: number, strength = 1) => {
    strip.visible = !!fade && strength > 0;
    if (!fade) return;
    uniforms.solid.value = fade.solid;
    uniforms.gone.value = fade.gone;
    uniforms.size.value = size;
    uniforms.strength.value = strength;
  };
}

/** Lays the blue over the court. */
export function buildBlue(builder: Builder, scene: THREE.Scene) {
  const layTop = buildStrip(builder, scene, false);
  const layBelow = buildStrip(builder, scene, false);
  const layBeside = buildStrip(builder, scene, true);

  /** Returns the part of the canvas that isn't solid blue, which is all that has to be drawn. */
  return ({ top, below, beside }: Blue, canvas: Size) => {
    layTop(top, canvas.h);
    layBelow(below, canvas.h);
    layBeside(beside, canvas.w, beside?.strength);
    return {
      left: beside?.strength === 1 ? beside.solid : 0,
      top: top.solid,
      right: canvas.w,
      bottom: below ? Math.min(below.solid, canvas.h) : canvas.h,
    };
  };
}
