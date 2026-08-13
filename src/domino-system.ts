import {
  createSystem,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  Color,
  Vector3,
  Group,
  CylinderGeometry,
  SphereGeometry,
  RingGeometry,
  DoubleSide,
  AdditiveBlending,
} from '@iwsdk/core';

const DOMINO_WIDTH = 0.15;
const DOMINO_HEIGHT = 0.4;
const DOMINO_DEPTH = 0.06;
const TRIGGER_DISTANCE = 0.35;
const BOMB_RADIUS = 1.5;
const JUMP_DISTANCE = 1.2;
const FALL_SPEED = 3.5;

const DOMINO_COLORS = [
  new Color(0, 0.9, 1),     // cyan
  new Color(1, 0, 1),       // magenta
  new Color(0, 1, 0.5),     // green
  new Color(1, 0.67, 0),    // amber
  new Color(0.5, 0, 1),     // purple
  new Color(1, 0.2, 0.2),   // red
];

interface DominoData {
  object3D: Group;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  fallAngle: number;
  isFalling: boolean;
  hasFallen: boolean;
  dominoType: number;
  colorIndex: number;
  triggerTime: number;
}

interface TargetData {
  object3D: Group;
  x: number;
  z: number;
  isHit: boolean;
  points: number;
}

interface ParticleData {
  object3D: Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class DominoSystem extends createSystem({}) {
  public dominoes: DominoData[] = [];
  public targets: TargetData[] = [];
  private particles: ParticleData[] = [];
  private ghostGroup!: Group;

  private dominoGeo!: BoxGeometry;
  private dominoMaterials: MeshStandardMaterial[] = [];
  private splitterGeo!: CylinderGeometry;
  private bombGeo!: SphereGeometry;
  private jumperGeo!: BoxGeometry;
  private particleGeo!: BoxGeometry;
  private particleMat!: MeshStandardMaterial;
  private targetGeo!: CylinderGeometry;
  private targetRingGeo!: RingGeometry;
  private targetMat!: MeshStandardMaterial;
  private targetRingMat!: MeshStandardMaterial;

  public chainLength = 0;
  public longestChain = 0;
  public cascading = false;
  private cascadeTimer = 0;

  private axisVec!: Vector3;

  init() {
    this.axisVec = new Vector3();

    this.dominoGeo = new BoxGeometry(DOMINO_WIDTH, DOMINO_HEIGHT, DOMINO_DEPTH);
    this.splitterGeo = new CylinderGeometry(0.08, 0.08, DOMINO_HEIGHT, 6);
    this.bombGeo = new SphereGeometry(0.1, 8, 6);
    this.jumperGeo = new BoxGeometry(DOMINO_WIDTH, DOMINO_HEIGHT, DOMINO_DEPTH);
    this.particleGeo = new BoxGeometry(0.03, 0.03, 0.03);
    this.particleMat = new MeshStandardMaterial({
      color: new Color(0, 1, 1),
      emissive: new Color(0, 0.5, 0.5),
      transparent: true,
      opacity: 0.8,
      blending: AdditiveBlending,
    });
    this.targetGeo = new CylinderGeometry(0.4, 0.4, 0.05, 16);
    this.targetRingGeo = new RingGeometry(0.35, 0.45, 16);
    this.targetMat = new MeshStandardMaterial({
      color: new Color(1, 0.67, 0),
      emissive: new Color(0.5, 0.33, 0),
      transparent: true,
      opacity: 0.7,
    });
    this.targetRingMat = new MeshStandardMaterial({
      color: new Color(1, 0.67, 0),
      emissive: new Color(0.5, 0.33, 0),
      transparent: true,
      opacity: 0.5,
      side: DoubleSide,
      blending: AdditiveBlending,
    });

    for (const c of DOMINO_COLORS) {
      this.dominoMaterials.push(
        new MeshStandardMaterial({
          color: c,
          emissive: c.clone().multiplyScalar(0.3),
          roughness: 0.3,
          metalness: 0.6,
        })
      );
    }

    // Ghost domino for placement preview
    this.ghostGroup = new Group();
    const ghostMesh = new Mesh(
      this.dominoGeo,
      new MeshStandardMaterial({
        color: new Color(1, 1, 1),
        emissive: new Color(0.2, 0.2, 0.2),
        transparent: true,
        opacity: 0.35,
        wireframe: true,
      })
    );
    ghostMesh.position.y = DOMINO_HEIGHT / 2;
    this.ghostGroup.add(ghostMesh);
    const ghostEntity = this.world.createTransformEntity(this.ghostGroup);
    ghostEntity.object3D!.position.set(0, 0.01, 0);
    this.ghostGroup.visible = false;
  }

  placeDomino(x: number, z: number, dirX: number, dirZ: number, type: number, colorIdx: number): DominoData | null {
    for (const d of this.dominoes) {
      const dx = d.x - x;
      const dz = d.z - z;
      if (Math.sqrt(dx * dx + dz * dz) < 0.2) return null;
    }

    const group = new Group();
    const matIndex = colorIdx % this.dominoMaterials.length;
    let mesh: Mesh;

    if (type === 1) { // splitter
      const mat = this.dominoMaterials[matIndex].clone();
      mat.emissive = new Color(0.5, 0, 0.5);
      mesh = new Mesh(this.splitterGeo, mat);
    } else if (type === 2) { // bomb
      const mat = this.dominoMaterials[matIndex].clone();
      mat.emissive = new Color(0.5, 0.1, 0);
      mesh = new Mesh(this.bombGeo, mat);
    } else if (type === 3) { // jumper
      const mat = this.dominoMaterials[matIndex].clone();
      mat.emissive = new Color(0, 0.3, 0.15);
      mesh = new Mesh(this.jumperGeo, mat);
      const stripe = new Mesh(
        new BoxGeometry(DOMINO_WIDTH + 0.01, 0.05, DOMINO_DEPTH + 0.01),
        new MeshStandardMaterial({ color: new Color(0, 1, 0.5), emissive: new Color(0, 0.3, 0.15) })
      );
      stripe.position.y = DOMINO_HEIGHT * 0.35;
      group.add(stripe);
    } else {
      mesh = new Mesh(this.dominoGeo, this.dominoMaterials[matIndex]);
    }
    mesh.position.y = DOMINO_HEIGHT / 2;
    mesh.castShadow = true;
    group.add(mesh);

    const entity = this.world.createTransformEntity(group);
    entity.object3D!.position.set(x, 0.01, z);

    const data: DominoData = {
      object3D: group,
      x, z, dirX, dirZ,
      fallAngle: 0,
      isFalling: false,
      hasFallen: false,
      dominoType: type,
      colorIndex: colorIdx,
      triggerTime: -1,
    };
    this.dominoes.push(data);
    return data;
  }

  removeDominoAt(x: number, z: number): boolean {
    for (let i = this.dominoes.length - 1; i >= 0; i--) {
      const d = this.dominoes[i];
      if (!d.isFalling && !d.hasFallen) {
        const dx = d.x - x;
        const dz = d.z - z;
        if (Math.sqrt(dx * dx + dz * dz) < 0.25) {
          d.object3D.parent?.remove(d.object3D);
          this.dominoes.splice(i, 1);
          return true;
        }
      }
    }
    return false;
  }

  tipDomino(x: number, z: number): boolean {
    if (this.cascading) return false;
    let closest: DominoData | null = null;
    let closestDist = 0.5;
    for (const d of this.dominoes) {
      if (d.isFalling || d.hasFallen) continue;
      const dx = d.x - x;
      const dz = d.z - z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < closestDist) {
        closestDist = dist;
        closest = d;
      }
    }
    if (closest) {
      closest.isFalling = true;
      closest.triggerTime = 0;
      this.cascading = true;
      this.chainLength = 1;
      this.cascadeTimer = 0;
      return true;
    }
    return false;
  }

  addTarget(x: number, z: number, points: number) {
    const group = new Group();
    const platform = new Mesh(this.targetGeo, this.targetMat.clone());
    group.add(platform);
    const ring = new Mesh(this.targetRingGeo, this.targetRingMat.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);

    const entity = this.world.createTransformEntity(group);
    entity.object3D!.position.set(x, 0.01, z);

    this.targets.push({ object3D: group, x, z, isHit: false, points });
  }

  clearAll() {
    for (const d of this.dominoes) d.object3D.parent?.remove(d.object3D);
    this.dominoes.length = 0;
    for (const t of this.targets) t.object3D.parent?.remove(t.object3D);
    this.targets.length = 0;
    for (const p of this.particles) p.object3D.parent?.remove(p.object3D);
    this.particles.length = 0;
    this.chainLength = 0;
    this.cascading = false;
    this.cascadeTimer = 0;
  }

  showGhost(x: number, z: number, visible: boolean) {
    this.ghostGroup.visible = visible;
    if (visible) {
      this.ghostGroup.position.set(x, 0.01, z);
    }
  }

  get allTargetsHit(): boolean {
    return this.targets.length > 0 && this.targets.every(t => t.isHit);
  }

  get hitTargetCount(): number {
    return this.targets.filter(t => t.isHit).length;
  }

  private spawnParticles(x: number, y: number, z: number, color: Color, count: number) {
    for (let i = 0; i < count; i++) {
      const mat = this.particleMat.clone();
      mat.color.copy(color);
      mat.emissive.copy(color).multiplyScalar(0.5);
      const mesh = new Mesh(this.particleGeo, mat);
      const entity = this.world.createTransformEntity(mesh);
      entity.object3D!.position.set(x, y, z);
      this.particles.push({
        object3D: mesh,
        vx: (Math.random() - 0.5) * 2,
        vy: Math.random() * 3 + 1,
        vz: (Math.random() - 0.5) * 2,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.5,
      });
    }
  }

  private triggerNeighbors(d: DominoData, newFalls: DominoData[]) {
    for (const other of this.dominoes) {
      if (other === d || other.isFalling || other.hasFallen) continue;
      const dx = other.x - d.x;
      const dz = other.z - d.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < TRIGGER_DISTANCE) {
        if (dist > 0.01) {
          other.dirX = dx / dist;
          other.dirZ = dz / dist;
        }
        newFalls.push(other);
      }
    }
  }

  private handleBombExplosion(d: DominoData, newFalls: DominoData[]) {
    this.spawnParticles(d.x, 0.3, d.z, new Color(1, 0.3, 0), 20);
    for (const other of this.dominoes) {
      if (other === d || other.isFalling || other.hasFallen) continue;
      const dx = other.x - d.x;
      const dz = other.z - d.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < BOMB_RADIUS && dist > 0.01) {
        other.dirX = dx / dist;
        other.dirZ = dz / dist;
        newFalls.push(other);
      }
    }
  }

  private handleSplitter(d: DominoData, newFalls: DominoData[]) {
    const candidates: { domino: DominoData; dist: number }[] = [];
    for (const other of this.dominoes) {
      if (other === d || other.isFalling || other.hasFallen) continue;
      const dx = other.x - d.x;
      const dz = other.z - d.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < TRIGGER_DISTANCE * 2) {
        candidates.push({ domino: other, dist });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    let count = 0;
    for (const c of candidates) {
      if (count >= 2) break;
      const dx = c.domino.x - d.x;
      const dz = c.domino.z - d.z;
      const dist = c.dist;
      if (dist > 0.01) {
        c.domino.dirX = dx / dist;
        c.domino.dirZ = dz / dist;
      }
      newFalls.push(c.domino);
      count++;
    }
    if (count === 0) this.triggerNeighbors(d, newFalls);
  }

  private handleJumper(d: DominoData, newFalls: DominoData[]) {
    let found = false;
    for (const other of this.dominoes) {
      if (other === d || other.isFalling || other.hasFallen) continue;
      const dx = other.x - d.x;
      const dz = other.z - d.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < JUMP_DISTANCE && dist > TRIGGER_DISTANCE * 0.5 && dist > 0.01) {
        other.dirX = dx / dist;
        other.dirZ = dz / dist;
        newFalls.push(other);
        found = true;
      }
    }
    if (!found) this.triggerNeighbors(d, newFalls);
  }

  update(delta: number, time: number) {
    const newFalls: DominoData[] = [];

    for (const d of this.dominoes) {
      if (d.isFalling && !d.hasFallen) {
        d.fallAngle += FALL_SPEED * delta;
        if (d.fallAngle >= Math.PI / 2) {
          d.fallAngle = Math.PI / 2;
          d.hasFallen = true;
          d.isFalling = false;

          const colorIdx = d.colorIndex % DOMINO_COLORS.length;
          this.spawnParticles(d.x, 0.1, d.z, DOMINO_COLORS[colorIdx], 5);

          if (d.dominoType === 2) {
            this.handleBombExplosion(d, newFalls);
          } else if (d.dominoType === 1) {
            this.handleSplitter(d, newFalls);
          } else if (d.dominoType === 3) {
            this.handleJumper(d, newFalls);
          } else {
            this.triggerNeighbors(d, newFalls);
          }

          for (const t of this.targets) {
            if (!t.isHit) {
              const dx = t.x - d.x;
              const dz = t.z - d.z;
              if (Math.sqrt(dx * dx + dz * dz) < 0.5) {
                t.isHit = true;
                const mat = (t.object3D.children[0] as Mesh).material as MeshStandardMaterial;
                mat.emissive.set(0, 1, 0);
                this.spawnParticles(t.x, 0.2, t.z, new Color(1, 0.67, 0), 10);
              }
            }
          }
        }

        // Apply rotation around fall axis
        this.axisVec.set(-d.dirZ, 0, d.dirX).normalize();
        d.object3D.setRotationFromAxisAngle(this.axisVec, d.fallAngle);
      }
    }

    for (const nd of newFalls) {
      if (!nd.isFalling && !nd.hasFallen) {
        nd.isFalling = true;
        nd.triggerTime = 0;
        this.chainLength++;
        if (this.chainLength > this.longestChain) {
          this.longestChain = this.chainLength;
        }
      }
    }

    if (this.cascading) {
      const anyFalling = this.dominoes.some(d => d.isFalling);
      if (!anyFalling) {
        this.cascadeTimer += delta;
        if (this.cascadeTimer > 0.3) {
          this.cascading = false;
        }
      } else {
        this.cascadeTimer = 0;
      }
    }

    // Animate target zones
    for (const t of this.targets) {
      if (!t.isHit) {
        const pulse = Math.sin(time * 3 + t.x * 2) * 0.3 + 0.7;
        const ring = t.object3D.children[1] as Mesh;
        if (ring) {
          ring.scale.setScalar(0.8 + pulse * 0.4);
          (ring.material as MeshStandardMaterial).opacity = pulse * 0.6;
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += delta;
      if (p.life >= p.maxLife) {
        p.object3D.parent?.remove(p.object3D);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 5 * delta;
      p.object3D.position.x += p.vx * delta;
      p.object3D.position.y += p.vy * delta;
      p.object3D.position.z += p.vz * delta;
      (p.object3D.material as MeshStandardMaterial).opacity = (1 - p.life / p.maxLife) * 0.8;
    }
  }
}
