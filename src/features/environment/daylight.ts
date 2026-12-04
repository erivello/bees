import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
  Object3D,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PMREMGenerator, type WebGPURenderer } from 'three/webgpu';
import type { BoundsMetres } from '../../domain/shadow';

/** Where the sunlight comes from: high, from the front right of the hive. */
const SUN_DIRECTION = new Vector3(4, 8, 5).normalize();
/** How far the sun sits from the shadow casters, in metres. */
const SUN_DISTANCE = 10;
/** Room around the shadow casters, in metres, so soft edges are not cut off. */
const SHADOW_MARGIN = 0.1;

/** The daylight environment plus the sun that quality tiers turn on and off. */
export interface DaylightEnvironment {
  /** Small PMREM environment for the metal materials only. */
  environment: Texture;
  /** The shadow-casting directional light. */
  sun: DirectionalLight;
}

/**
 * Daylight sky, sun and a grassy ground plane for the apiary scene. Returns a
 * small PMREM environment for the metal materials only, so the rest of the
 * scene keeps the plain daylight brightness.
 */
export function createDaylightEnvironment(
  scene: Scene,
  renderer: WebGPURenderer,
): DaylightEnvironment {
  const skyColor = new Color(0xbcd7ea);
  scene.background = skyColor;
  scene.fog = new Fog(skyColor, 10, 40);

  const skyLight = new HemisphereLight(0xffffff, 0x6b7f4b, 1.3);
  scene.add(skyLight);

  // The shadow map size comes from the quality tier and the shadow area from
  // fitSunShadow, so here the sun only gets its colour, strength and bias.
  const sun = new DirectionalLight(0xfff3d6, 2.4);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE);
  sun.castShadow = true;
  sun.shadow.normalBias = 0.005;
  scene.add(sun, sun.target);

  const ground = new Mesh(
    new PlaneGeometry(60, 60),
    new MeshStandardMaterial({ color: 0x6f8f4a, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // A small studio environment gives the metal roof and excluder bars something
  // to reflect, so they read as sheet metal instead of flat grey paint. It is
  // applied to those materials only, never to the whole scene.
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  return { environment, sun };
}

/**
 * Points the sun at the shadow casters and fits its shadow camera tightly
 * around them. Three's default covers 10 × 10 m, which spreads the shadow map
 * so thin that the hive's shadows come out jagged; fitted to the hive and the
 * components beside it, each shadow map pixel is a few millimetres across.
 * Shadows the casters throw onto the ground beyond the box stay inside the
 * camera, because they lie on the same sun rays as the casters.
 */
export function fitSunShadow(sun: DirectionalLight, bounds: BoundsMetres): void {
  const { min, max } = bounds;
  const centre = new Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);

  sun.position.copy(centre).addScaledVector(SUN_DIRECTION, SUN_DISTANCE);
  sun.target.position.copy(centre);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();

  // The shadow camera sits at the sun and looks at the target, down its -z.
  // Express the box corners in that frame to find the extent it must cover.
  const toLightView = new Matrix4().lookAt(sun.position, centre, Object3D.DEFAULT_UP).transpose();
  const lightMin = new Vector3(Infinity, Infinity, Infinity);
  const lightMax = new Vector3(-Infinity, -Infinity, -Infinity);
  const corner = new Vector3();

  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        corner.set(x, y, z).sub(sun.position).applyMatrix4(toLightView);
        lightMin.min(corner);
        lightMax.max(corner);
      }
    }
  }

  const camera = sun.shadow.camera;
  camera.left = lightMin.x - SHADOW_MARGIN;
  camera.right = lightMax.x + SHADOW_MARGIN;
  camera.bottom = lightMin.y - SHADOW_MARGIN;
  camera.top = lightMax.y + SHADOW_MARGIN;
  camera.near = Math.max(0.01, -lightMax.z - SHADOW_MARGIN);
  // Reach past the box to the ground the casters' shadows fall on.
  camera.far = -lightMin.z + SUN_DISTANCE;
  camera.updateProjectionMatrix();
}

/** Reflects the metal environment only on the GLB's sheet-metal materials. */
export function applyMetalEnvironment(root: Object3D, environment: Texture): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }

    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material instanceof MeshStandardMaterial && material.name === 'HiveMetal') {
        material.envMap = environment;
        material.envMapIntensity = 0.7;
        material.needsUpdate = true;
      }
    }
  });
}
