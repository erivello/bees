import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  type Object3D,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PMREMGenerator, type WebGPURenderer } from 'three/webgpu';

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

  const sun = new DirectionalLight(0xfff3d6, 2.4);
  sun.position.set(4, 8, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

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
