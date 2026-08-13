import {
  World,
  Vector3,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  PointLight,
  AmbientLight,
  Color,
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
  Group,
  createSystem,
} from '@iwsdk/core';

const GRID_SIZE = 16;
const GRID_DIVISIONS = 32;
const STAR_COUNT = 2000;

export class EnvironmentSystem extends createSystem({}) {
  private starfield!: Points;

  init() {
    this.createPlatform();
    this.createGridLines();
    this.createStarfield();
    this.createLighting();
  }

  private createPlatform() {
    const geo = new BoxGeometry(GRID_SIZE, 0.15, GRID_SIZE);
    const mat = new MeshStandardMaterial({
      color: new Color(0.02, 0.02, 0.06),
      roughness: 0.3,
      metalness: 0.8,
    });
    const platform = new Mesh(geo, mat);
    platform.receiveShadow = true;
    const entity = this.world.createTransformEntity(platform);
    entity.object3D!.position.set(0, -0.075, -4);
  }

  private createGridLines() {
    const gridGroup = new Group();
    const lineMat = new MeshStandardMaterial({
      color: new Color(0, 0.4, 0.6),
      emissive: new Color(0, 0.15, 0.25),
      transparent: true,
      opacity: 0.4,
    });
    const lineGeo = new BoxGeometry(GRID_SIZE, 0.01, 0.02);
    const lineGeoZ = new BoxGeometry(0.02, 0.01, GRID_SIZE);

    const step = GRID_SIZE / GRID_DIVISIONS;
    const half = GRID_SIZE / 2;
    for (let i = 0; i <= GRID_DIVISIONS; i++) {
      const pos = -half + i * step;
      const lineX = new Mesh(lineGeo, lineMat);
      lineX.position.set(0, 0.005, pos);
      gridGroup.add(lineX);
      const lineZ = new Mesh(lineGeoZ, lineMat);
      lineZ.position.set(pos, 0.005, 0);
      gridGroup.add(lineZ);
    }
    const entity = this.world.createTransformEntity(gridGroup);
    entity.object3D!.position.set(0, 0, -4);
  }

  private createStarfield() {
    const positions = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const i3 = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = 30 + Math.random() * 20;
      positions[i3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = Math.abs(r * Math.cos(phi)) + 2;
      positions[i3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 4;
      const brightness = 0.3 + Math.random() * 0.7;
      colors[i3] = brightness;
      colors[i3 + 1] = brightness;
      colors[i3 + 2] = brightness * (0.8 + Math.random() * 0.2);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    const mat = new PointsMaterial({
      size: 0.15,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.starfield = new Points(geo, mat);
    this.world.createTransformEntity(this.starfield);
  }

  private createLighting() {
    const ambient = new AmbientLight(0x334466, 0.6);
    const ambientHolder = new Group();
    ambientHolder.add(ambient);
    this.world.createTransformEntity(ambientHolder);

    const mainLight = new PointLight(0x00aaff, 2, 30);
    const mainHolder = new Group();
    mainHolder.add(mainLight);
    const mainEntity = this.world.createTransformEntity(mainHolder);
    mainEntity.object3D!.position.set(0, 8, -4);

    const accentLight = new PointLight(0xff00ff, 1, 20);
    const accentHolder = new Group();
    accentHolder.add(accentLight);
    const accentEntity = this.world.createTransformEntity(accentHolder);
    accentEntity.object3D!.position.set(-5, 6, -6);
  }

  update(_delta: number, time: number) {
    if (this.starfield) {
      this.starfield.rotation.y = time * 0.003;
    }
  }
}
