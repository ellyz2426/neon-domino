import { createSystem } from '@iwsdk/core';
import { DominoSystem } from './domino-system';

interface WaveConfig {
  targetCount: number;
  dominoLimit: number;
  timeLimit: number;
  targetSpread: number;
  bonusPoints: number;
}

const WAVES: WaveConfig[] = [
  { targetCount: 2, dominoLimit: 15, timeLimit: 90, targetSpread: 3, bonusPoints: 200 },
  { targetCount: 3, dominoLimit: 20, timeLimit: 90, targetSpread: 4, bonusPoints: 300 },
  { targetCount: 3, dominoLimit: 22, timeLimit: 80, targetSpread: 5, bonusPoints: 400 },
  { targetCount: 4, dominoLimit: 25, timeLimit: 80, targetSpread: 5, bonusPoints: 500 },
  { targetCount: 4, dominoLimit: 28, timeLimit: 75, targetSpread: 6, bonusPoints: 600 },
  { targetCount: 5, dominoLimit: 30, timeLimit: 70, targetSpread: 6, bonusPoints: 700 },
  { targetCount: 5, dominoLimit: 32, timeLimit: 65, targetSpread: 7, bonusPoints: 800 },
  { targetCount: 6, dominoLimit: 35, timeLimit: 60, targetSpread: 7, bonusPoints: 1000 },
];

export type GameState = 'menu' | 'playing' | 'placing' | 'cascading' | 'wave_complete' | 'game_over' | 'paused';

export class GameSystem extends createSystem({}) {
  public state: GameState = 'menu';
  public score = 0;
  public wave = 0;
  public dominoesPlaced = 0;
  public dominoLimit = 15;
  public timeRemaining = 90;
  public selectedType = 0; // 0=normal, 1=splitter, 2=bomb, 3=jumper
  public longestChain = 0;
  public totalTargetsHit = 0;
  public wavesCompleted = 0;
  public difficulty: 'normal' | 'hard' = 'normal';

  private dominoSystem!: DominoSystem;
  private waveTransitionTimer = 0;
  private prevState: GameState = 'menu';

  // High scores
  public highScores: number[] = [];

  init() {
    this.dominoSystem = this.world.getSystem(DominoSystem)!;
    this.loadHighScores();
  }

  startGame() {
    this.score = 0;
    this.wave = 0;
    this.longestChain = 0;
    this.totalTargetsHit = 0;
    this.wavesCompleted = 0;
    this.selectedType = 0;
    this.dominoSystem.longestChain = 0;
    this.startWave();
  }

  startWave() {
    this.dominoSystem.clearAll();
    const config = this.getWaveConfig();
    this.dominoLimit = config.dominoLimit;
    this.timeRemaining = config.timeLimit;
    this.dominoesPlaced = 0;
    this.selectedType = 0;

    // Place targets
    for (let i = 0; i < config.targetCount; i++) {
      const angle = (i / config.targetCount) * Math.PI * 2 + Math.random() * 0.5;
      const r = 1.5 + Math.random() * config.targetSpread;
      const x = Math.cos(angle) * r;
      const z = -4 + Math.sin(angle) * r;
      this.dominoSystem.addTarget(x, z, 100 + this.wave * 25);
    }

    this.state = 'placing';
  }

  private getWaveConfig(): WaveConfig {
    const idx = Math.min(this.wave, WAVES.length - 1);
    const config = { ...WAVES[idx] };
    if (this.difficulty === 'hard') {
      config.dominoLimit = Math.floor(config.dominoLimit * 0.7);
      config.timeLimit = Math.floor(config.timeLimit * 0.7);
    }
    return config;
  }

  triggerCascade(x: number, z: number): boolean {
    if (this.state !== 'placing') return false;
    const tipped = this.dominoSystem.tipDomino(x, z);
    if (tipped) {
      this.state = 'cascading';
    }
    return tipped;
  }

  placeDomino(x: number, z: number, dirX: number, dirZ: number): boolean {
    if (this.state !== 'placing') return false;
    if (this.dominoesPlaced >= this.dominoLimit) return false;

    const colorIdx = this.dominoesPlaced % 6;
    const result = this.dominoSystem.placeDomino(x, z, dirX, dirZ, this.selectedType, colorIdx);
    if (result) {
      this.dominoesPlaced++;
      return true;
    }
    return false;
  }

  removeDomino(x: number, z: number): boolean {
    if (this.state !== 'placing') return false;
    const removed = this.dominoSystem.removeDominoAt(x, z);
    if (removed) {
      this.dominoesPlaced = Math.max(0, this.dominoesPlaced - 1);
    }
    return removed;
  }

  cycleType(direction: number) {
    this.selectedType = ((this.selectedType + direction) % 4 + 4) % 4;
  }

  pause() {
    if (this.state === 'placing' || this.state === 'cascading') {
      this.prevState = this.state;
      this.state = 'paused';
    }
  }

  resume() {
    if (this.state === 'paused') {
      this.state = this.prevState;
    }
  }

  private endWave() {
    const config = this.getWaveConfig();
    const targetsHit = this.dominoSystem.hitTargetCount;
    this.totalTargetsHit += targetsHit;

    // Score: targets × chain multiplier
    const chainMultiplier = Math.max(1, Math.floor(this.dominoSystem.chainLength / 3));
    const targetScore = targetsHit * config.bonusPoints;
    const chainBonus = this.dominoSystem.chainLength * 10 * chainMultiplier;
    const timeBonus = Math.floor(this.timeRemaining) * 5;
    const perfectBonus = this.dominoSystem.allTargetsHit ? config.bonusPoints * 2 : 0;
    this.score += targetScore + chainBonus + timeBonus + perfectBonus;

    if (this.dominoSystem.chainLength > this.longestChain) {
      this.longestChain = this.dominoSystem.chainLength;
    }
    if (this.dominoSystem.longestChain > this.longestChain) {
      this.longestChain = this.dominoSystem.longestChain;
    }

    this.wavesCompleted++;

    if (this.wave >= WAVES.length - 1 || !this.dominoSystem.allTargetsHit) {
      this.gameOver();
    } else {
      this.wave++;
      this.waveTransitionTimer = 2;
      this.state = 'wave_complete';
    }
  }

  private gameOver() {
    this.state = 'game_over';
    this.saveHighScore(this.score);
  }

  private loadHighScores() {
    try {
      const stored = localStorage.getItem('neon-domino-highscores');
      this.highScores = stored ? JSON.parse(stored) : [];
    } catch {
      this.highScores = [];
    }
  }

  private saveHighScore(score: number) {
    this.highScores.push(score);
    this.highScores.sort((a, b) => b - a);
    this.highScores = this.highScores.slice(0, 5);
    try {
      localStorage.setItem('neon-domino-highscores', JSON.stringify(this.highScores));
    } catch { /* noop */ }
  }

  update(delta: number, _time: number) {
    if (this.state === 'placing') {
      this.timeRemaining -= delta;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.gameOver();
      }
    }

    if (this.state === 'cascading') {
      if (!this.dominoSystem.cascading) {
        this.endWave();
      }
    }

    if (this.state === 'wave_complete') {
      this.waveTransitionTimer -= delta;
      if (this.waveTransitionTimer <= 0) {
        this.startWave();
      }
    }
  }
}
