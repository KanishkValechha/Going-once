import * as THREE from 'three';
import type { Builder } from '@/components/landing/court/builder';

const SHADE = '#0a349b';
/** Just above the floor, so its paint is in the shade too. */
const FLOOR = 0.03;

/** Paints a thing flat on the floor, away from the light. */
function createShade({ flat }: Builder, toSun: THREE.Vector3) {
  const shade = flat(SHADE, {
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Or three draws each side on its own, and sets the material up again every time.
    forceSinglePass: true,
    // Where two shadows meet, or the two sides of one, the floor only gets darker once.
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  const lean = [toSun.x / toSun.y, toSun.z / toSun.y].map((n) => n.toFixed(4));
  shade.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float height;\nvoid main() {').replace(
      '#include <project_vertex>',
      `vec4 spot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        spot = modelMatrix * spot;
        height = spot.y;
        spot.xz -= vec2(${lean}) * (height - ${FLOOR});
        spot.y = ${FLOOR};
        vec4 mvPosition = viewMatrix * spot;
        gl_Position = projectionMatrix * mvPosition;`,
    );
    // What hasn't come up through the floor yet has no shadow on it.
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `varying float height;\nvoid main() { if (height < ${FLOOR}) discard;`,
    );
  };
  return shade;
}

/**
 * Puts the shadow of everything that casts one on the floor, by drawing it once more in the colour of the shade and flat.
 * A shadow map would have to be read for every pixel of the floor, which is the most a phone would have to do here. The
 * tops of the boxes still use one. `toSun` points at the light.
 */
export function buildShade(builder: Builder, scene: THREE.Scene, toSun: THREE.Vector3) {
  const one = createShade(builder, toSun);
  // Shared by both kinds of mesh, it would be set up again for each of them on every frame.
  const many = createShade(builder, toSun);

  const casters: THREE.Mesh[] = [];
  scene.traverse((part) => {
    if (part instanceof THREE.Mesh && part.castShadow) casters.push(part);
  });
  casters.forEach((caster) => {
    let shadow = new THREE.Mesh(caster.geometry, one);
    if (caster instanceof THREE.InstancedMesh) {
      // The same goes for the one three draws its shadow map with.
      caster.customDepthMaterial = builder.keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
      shadow = Object.assign(new THREE.InstancedMesh(caster.geometry, many, caster.count), {
        instanceMatrix: caster.instanceMatrix,
      });
    }
    shadow.renderOrder = 5;
    // It can be in view while what casts it is not.
    shadow.frustumCulled = false;
    caster.add(shadow);
  });
}
