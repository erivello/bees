import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Daylight sky, sun and a grassy ground plane for the apiary scene. */
export function createDaylightEnvironment(scene: Scene, renderer: WebGLRenderer): void {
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
  // to reflect, so they read as sheet metal instead of flat grey paint.
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();
}
