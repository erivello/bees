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
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { PMREMGenerator, type WebGPURenderer } from 'three/webgpu';
import type { ShadowQuality } from '../../domain/quality';
import { skyAppearance, type SkySettings, type Vector3Like } from '../../domain/sky';
import { shouldCastShadows, type BoundsMetres } from '../../domain/shadow';

/** How far the sun sits from the shadow casters, in metres. */
const SUN_DISTANCE = 10;
/** Room around the shadow casters, in metres, so soft edges are not cut off. */
const SHADOW_MARGIN = 0.1;
/** How far the casters' shadows may reach across the ground, in metres. */
const MAX_SHADOW_REACH = 8;
/** Below this sun height the ground projection is too long to fit usefully. */
const MIN_SHADOW_SUN_HEIGHT = 0.02;
/** The skydome is drawn at the far plane; a large box keeps its directions stable. */
const SKY_SCALE = 10000;

/** The daylight environment plus the sun that quality tiers turn on and off. */
export interface DaylightEnvironment {
  /** Small PMREM environment for the metal materials only. */
  environment: Texture;
  /** The shadow-casting directional light. */
  sun: DirectionalLight;
  /** Applies an hour, month and weather choice, lights and shadows included. */
  setSky(settings: SkySettings, bounds: BoundsMetres): void;
  /** Tells the sun whether the active quality tier wants shadows. */
  setShadowQuality(quality: ShadowQuality): void;
}

/**
 * Procedural daylight sky, sun and a grassy ground plane for the apiary scene.
 * The sky is a TSL `SkyMesh` (ADR 0007) whose colour, clouds, sun disc, light
 * colour and shadows follow the chosen hour, month and weather. Returns a small
 * PMREM environment for the metal materials only, so the rest of the scene keeps
 * the sky's own brightness.
 */
export function createDaylightEnvironment(
  scene: Scene,
  renderer: WebGPURenderer,
  initial: SkySettings,
  bounds: BoundsMetres,
): DaylightEnvironment {
  const sky = new SkyMesh();
  sky.scale.setScalar(SKY_SCALE);
  sky.frustumCulled = false;
  // Clouds do not drift on their own: the app renders on demand (ADR 0010), so
  // an idle scene must not need frames just to keep the sky moving.
  sky.cloudSpeed.value = 0;
  scene.add(sky);

  const background = new Color(0xbcd7ea);
  scene.background = background;

  const fog = new Fog(0xbcd7ea, 10, 40);
  scene.fog = fog;

  const skyLight = new HemisphereLight(0xffffff, 0x6b7f4b, 1.3);
  scene.add(skyLight);

  // The shadow map size comes from the quality tier and the shadow area from
  // fitSunShadow, so here the sun only gets its colour, strength and bias.
  const sun = new DirectionalLight(0xfff3d6, 2.4);
  sun.shadow.normalBias = 0.005;
  scene.add(sun, sun.target);

  // The tier decides whether shadows are wanted; the sky decides whether the
  // sun is up. Both must agree, so an idle night draws no empty shadow pass.
  let shadowQuality: ShadowQuality = 'soft';
  let sunIntensity = 0;
  const refreshShadowPass = (): void => {
    sun.castShadow = shouldCastShadows(shadowQuality, sunIntensity);
  };

  const ground = new Mesh(
    new PlaneGeometry(60, 60),
    new MeshStandardMaterial({ color: 0x6f8f4a, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const sunDirection = new Vector3();

  function applySky(settings: SkySettings): void {
    const appearance = skyAppearance(settings);

    sunDirection.set(
      appearance.sunDirection.x,
      appearance.sunDirection.y,
      appearance.sunDirection.z,
    );
    sky.sunPosition.value.copy(sunDirection);
    sky.turbidity.value = appearance.turbidity;
    sky.rayleigh.value = appearance.rayleigh;
    sky.cloudCoverage.value = appearance.cloudCoverage;
    sky.cloudDensity.value = appearance.cloudDensity;
    sky.cloudElevation.value = appearance.cloudElevation;
    sky.showSunDisc.value = appearance.sunDiscVisible ? 1 : 0;

    sun.color.setHex(appearance.sunColorHex);
    sun.intensity = appearance.sunIntensity;
    sunIntensity = appearance.sunIntensity;
    refreshShadowPass();
    skyLight.color.setHex(appearance.skyColorHex);
    skyLight.groundColor.setHex(appearance.groundColorHex);
    skyLight.intensity = appearance.hemisphereIntensity;

    background.setHex(appearance.fogColorHex);
    fog.color.setHex(appearance.fogColorHex);
    renderer.toneMappingExposure = appearance.exposure;

    fitSunShadow(sun, bounds, appearance.sunDirection);
  }

  applySky(initial);

  // A small studio environment gives the metal roof and excluder bars something
  // to reflect, so they read as sheet metal instead of flat grey paint. It is
  // applied to those materials only, never to the whole scene.
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();

  return {
    environment,
    sun,
    setSky: applySky,
    setShadowQuality(quality: ShadowQuality): void {
      shadowQuality = quality;
      refreshShadowPass();
    },
  };
}

/**
 * Points the sun at the shadow casters and fits its shadow camera tightly
 * around them. Three's default covers 10 × 10 m, which spreads the shadow map
 * so thin that the hive's shadows come out jagged; fitted to the hive and the
 * components beside it, each shadow map pixel is a few millimetres across.
 *
 * The box is also stretched along the ground to where the casters' shadows fall,
 * so a low evening sun throws visibly longer shadows instead of clipping them at
 * the box edge. The reach is capped to keep the shadow map budget (ADR 0010).
 */
export function fitSunShadow(
  sun: DirectionalLight,
  bounds: BoundsMetres,
  direction: Vector3Like,
): void {
  const { min, max } = bounds;
  const centre = new Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
  const sunDirection = new Vector3(direction.x, direction.y, direction.z).normalize();

  sun.position.copy(centre).addScaledVector(sunDirection, SUN_DISTANCE);
  sun.target.position.copy(centre);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();

  // Project the box corners along the sun rays to the ground, so the fitted
  // area contains the shadows themselves, not only the objects casting them.
  let shadowMinX = min.x;
  let shadowMaxX = max.x;
  let shadowMinZ = min.z;
  let shadowMaxZ = max.z;

  if (sunDirection.y > MIN_SHADOW_SUN_HEIGHT) {
    const horizontalReach = Math.hypot(sunDirection.x, sunDirection.z);
    const maxStep = horizontalReach > 0 ? MAX_SHADOW_REACH / horizontalReach : 0;

    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          const step = Math.min(y / sunDirection.y, maxStep);
          shadowMinX = Math.min(shadowMinX, x - sunDirection.x * step);
          shadowMaxX = Math.max(shadowMaxX, x - sunDirection.x * step);
          shadowMinZ = Math.min(shadowMinZ, z - sunDirection.z * step);
          shadowMaxZ = Math.max(shadowMaxZ, z - sunDirection.z * step);
        }
      }
    }
  }

  // The shadow camera sits at the sun and looks at the target, down its -z.
  // Express the box corners in that frame to find the extent it must cover.
  const toLightView = new Matrix4().lookAt(sun.position, centre, Object3D.DEFAULT_UP).transpose();
  const lightMin = new Vector3(Infinity, Infinity, Infinity);
  const lightMax = new Vector3(-Infinity, -Infinity, -Infinity);
  const corner = new Vector3();

  for (const x of [shadowMinX, shadowMaxX]) {
    for (const y of [min.y, max.y]) {
      for (const z of [shadowMinZ, shadowMaxZ]) {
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
