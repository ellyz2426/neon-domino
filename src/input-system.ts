import {
  createSystem,
  Vector3,
  Raycaster,
  Plane,
  Vector2,
  InputComponent,
} from '@iwsdk/core';
import { GameSystem } from './game-system';
import { DominoSystem } from './domino-system';
import { AudioSystem } from './audio-system';
import { UISystem } from './ui-system';

const GROUND_Y = 0.01;

export class InputSystem extends createSystem({}) {
  private gameSystem!: GameSystem;
  private dominoSystem!: DominoSystem;
  private audioSystem!: AudioSystem;
  private uiSystem!: UISystem;

  private groundPlane!: Plane;
  private tempVec!: Vector3;
  private tempDir!: Vector3;
  private intersectPoint!: Vector3;
  private raycaster!: Raycaster;
  private mouse!: Vector2;

  private lastScrollY = 0;
  private placingMode = true; // true = place, false = tip

  // Browser mouse tracking
  private mouseX = 0;
  private mouseY = 0;
  private mouseDown = false;
  private rightDown = false;
  private mouseClicked = false;
  private rightClicked = false;

  init() {
    this.gameSystem = this.world.getSystem(GameSystem)!;
    this.dominoSystem = this.world.getSystem(DominoSystem)!;
    this.audioSystem = this.world.getSystem(AudioSystem)!;
    this.uiSystem = this.world.getSystem(UISystem)!;

    this.groundPlane = new Plane(new Vector3(0, 1, 0), -GROUND_Y);
    this.tempVec = new Vector3();
    this.tempDir = new Vector3();
    this.intersectPoint = new Vector3();
    this.raycaster = new Raycaster();
    this.mouse = new Vector2();

    if (typeof window !== 'undefined') {
      window.addEventListener('wheel', (e: WheelEvent) => {
        if (this.gameSystem.state === 'placing') {
          this.gameSystem.cycleType(e.deltaY > 0 ? 1 : -1);
          this.audioSystem.playUIClick();
        }
      });
      window.addEventListener('mousemove', (e: MouseEvent) => {
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
      });
      window.addEventListener('mousedown', (e: MouseEvent) => {
        if (e.button === 0) { this.mouseDown = true; this.mouseClicked = true; }
        if (e.button === 2) { this.rightDown = true; this.rightClicked = true; }
      });
      window.addEventListener('mouseup', (e: MouseEvent) => {
        if (e.button === 0) this.mouseDown = false;
        if (e.button === 2) this.rightDown = false;
      });
      window.addEventListener('contextmenu', (e: Event) => e.preventDefault());
    }
  }

  update(_delta: number, _time: number) {
    this.handleXRInput();
    this.handleBrowserInput();
    this.mouseClicked = false;
    this.rightClicked = false;
  }

  private handleXRInput() {
    const gamepads = this.world.input.xr.gamepads;
    if (!gamepads) return;

    const rightPad = gamepads.right;
    const leftPad = gamepads.left;
    if (!rightPad) return;

    // Trigger: place or tip domino
    if (rightPad.getButtonDown(InputComponent.Trigger)) {
      if (this.gameSystem.state === 'placing') {
        const raySpace = this.world.player.raySpaces.right;
        if (raySpace) {
          this.tempVec.set(0, 0, 0);
          this.tempDir.set(0, 0, -1);
          raySpace.getWorldPosition(this.tempVec);
          raySpace.getWorldDirection(this.tempDir);
          this.tempDir.negate();

          this.raycaster.set(this.tempVec, this.tempDir);
          const dist = this.raycaster.ray.distanceToPlane(this.groundPlane);
          if (dist !== null && dist > 0 && dist < 20) {
            this.raycaster.ray.at(dist, this.intersectPoint);

            if (!this.placingMode) {
              if (this.gameSystem.triggerCascade(this.intersectPoint.x, this.intersectPoint.z)) {
                this.audioSystem.playDominoFall();
              }
            } else {
              const dirX = this.tempDir.x;
              const dirZ = this.tempDir.z;
              const len = Math.sqrt(dirX * dirX + dirZ * dirZ);
              if (this.gameSystem.placeDomino(
                this.intersectPoint.x, this.intersectPoint.z,
                len > 0.01 ? dirX / len : 0,
                len > 0.01 ? dirZ / len : 1,
              )) {
                this.audioSystem.playDominoPlace();
              }
            }
          }
        }
      }
    }

    // Squeeze: toggle place/tip mode
    if (rightPad.getButtonDown(InputComponent.Squeeze)) {
      this.placingMode = !this.placingMode;
      this.audioSystem.playUIClick();
    }

    // Thumbstick: cycle domino type
    const axes = rightPad.getAxesValues(InputComponent.Thumbstick);
    if (axes) {
      if (axes.y < -0.7 && this.lastScrollY >= -0.7) {
        this.gameSystem.cycleType(1);
        this.audioSystem.playUIClick();
      } else if (axes.y > 0.7 && this.lastScrollY <= 0.7) {
        this.gameSystem.cycleType(-1);
        this.audioSystem.playUIClick();
      }
      this.lastScrollY = axes.y;
    }

    // Left squeeze: pause
    if (leftPad?.getButtonDown(InputComponent.Squeeze)) {
      if (this.gameSystem.state === 'placing' || this.gameSystem.state === 'cascading') {
        this.gameSystem.pause();
      } else if (this.gameSystem.state === 'paused') {
        this.gameSystem.resume();
        this.uiSystem.showOnly('hud');
      }
    }
  }

  private handleBrowserInput() {
    const kb = this.world.input.keyboard;
    if (!kb) return;

    if (kb.getKeyDown('Escape')) {
      if (this.gameSystem.state === 'placing' || this.gameSystem.state === 'cascading') {
        this.gameSystem.pause();
      } else if (this.gameSystem.state === 'paused') {
        this.gameSystem.resume();
        this.uiSystem.showOnly('hud');
      }
    }

    if (kb.getKeyDown('Space')) {
      this.placingMode = !this.placingMode;
      this.audioSystem.playUIClick();
    }

    if (kb.getKeyDown('Digit1')) { this.gameSystem.selectedType = 0; this.audioSystem.playUIClick(); }
    if (kb.getKeyDown('Digit2')) { this.gameSystem.selectedType = 1; this.audioSystem.playUIClick(); }
    if (kb.getKeyDown('Digit3')) { this.gameSystem.selectedType = 2; this.audioSystem.playUIClick(); }
    if (kb.getKeyDown('Digit4')) { this.gameSystem.selectedType = 3; this.audioSystem.playUIClick(); }

    // Mouse-based ground plane placement
    if (this.gameSystem.state === 'placing' && typeof window !== 'undefined') {
      const camera = this.world.camera;
      this.mouse.set(
        (this.mouseX / window.innerWidth) * 2 - 1,
        -(this.mouseY / window.innerHeight) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.mouse, camera);
      const dist = this.raycaster.ray.distanceToPlane(this.groundPlane);

      if (dist !== null && dist > 0 && dist < 30) {
        this.raycaster.ray.at(dist, this.intersectPoint);
        this.dominoSystem.showGhost(this.intersectPoint.x, this.intersectPoint.z, true);

        if (this.mouseClicked) {
          if (this.placingMode) {
            const camDir = new Vector3();
            camera.getWorldDirection(camDir);
            const dirX = camDir.x;
            const dirZ = camDir.z;
            const len = Math.sqrt(dirX * dirX + dirZ * dirZ);
            if (this.gameSystem.placeDomino(
              this.intersectPoint.x, this.intersectPoint.z,
              len > 0.01 ? dirX / len : 0,
              len > 0.01 ? dirZ / len : 1,
            )) {
              this.audioSystem.playDominoPlace();
            }
          } else {
            if (this.gameSystem.triggerCascade(this.intersectPoint.x, this.intersectPoint.z)) {
              this.audioSystem.playDominoFall();
            }
          }
        }

        if (this.rightClicked) {
          if (this.gameSystem.removeDomino(this.intersectPoint.x, this.intersectPoint.z)) {
            this.audioSystem.playRemove();
          }
        }
      } else {
        this.dominoSystem.showGhost(0, 0, false);
      }
    } else {
      this.dominoSystem.showGhost(0, 0, false);
    }
  }
}
