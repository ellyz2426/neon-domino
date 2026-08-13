import { createSystem, UIKitMLAsset } from '@iwsdk/core';
import { GameSystem } from './game-system';
import { DominoSystem } from './domino-system';

const TYPE_NAMES = ['NORMAL', 'SPLITTER', 'BOMB', 'JUMPER'];

export class UISystem extends createSystem({}) {
  private menuPanel: UIKitMLAsset | undefined;
  private hudPanel: UIKitMLAsset | undefined;
  private gameOverPanel: UIKitMLAsset | undefined;
  private settingsPanel: UIKitMLAsset | undefined;
  private tutorialPanel: UIKitMLAsset | undefined;
  private highscorePanel: UIKitMLAsset | undefined;
  private pausePanel: UIKitMLAsset | undefined;

  private gameSystem!: GameSystem;
  private dominoSystem!: DominoSystem;
  private lastState = '';
  private lastScore = -1;
  private lastWave = -1;
  private lastDominoes = -1;
  private lastChain = -1;
  private lastTime = -1;
  private lastType = -1;

  init() {
    this.gameSystem = this.world.getSystem(GameSystem)!;
    this.dominoSystem = this.world.getSystem(DominoSystem)!;

    this.menuPanel = this.world.getSceneObject<UIKitMLAsset>('menu-panel');
    this.hudPanel = this.world.getSceneObject<UIKitMLAsset>('hud-panel');
    this.gameOverPanel = this.world.getSceneObject<UIKitMLAsset>('game-over-panel');
    this.settingsPanel = this.world.getSceneObject<UIKitMLAsset>('settings-panel');
    this.tutorialPanel = this.world.getSceneObject<UIKitMLAsset>('tutorial-panel');
    this.highscorePanel = this.world.getSceneObject<UIKitMLAsset>('highscore-panel');
    this.pausePanel = this.world.getSceneObject<UIKitMLAsset>('pause-panel');

    this.wireMenuPanel();
    this.wireGameOverPanel();
    this.wireSettingsPanel();
    this.wireTutorialPanel();
    this.wireHighscorePanel();
    this.wirePausePanel();

    this.showOnly('menu');
  }

  private wireMenuPanel() {
    this.menuPanel?.getElementById('btn-play')?.addEventListener('click', () => {
      this.gameSystem.startGame();
      this.showOnly('hud');
    });
    this.menuPanel?.getElementById('btn-settings')?.addEventListener('click', () => {
      this.showOnly('settings');
    });
    this.menuPanel?.getElementById('btn-tutorial')?.addEventListener('click', () => {
      this.showOnly('tutorial');
    });
    this.menuPanel?.getElementById('btn-highscores')?.addEventListener('click', () => {
      this.updateHighscoreDisplay();
      this.showOnly('highscore');
    });
  }

  private wireGameOverPanel() {
    this.gameOverPanel?.getElementById('btn-restart')?.addEventListener('click', () => {
      this.gameSystem.startGame();
      this.showOnly('hud');
    });
    this.gameOverPanel?.getElementById('btn-menu')?.addEventListener('click', () => {
      this.gameSystem.state = 'menu';
      this.showOnly('menu');
    });
  }

  private wireSettingsPanel() {
    const volumeEl = this.settingsPanel?.getElementById('volume-value');
    let volumeState = 'HIGH';
    volumeEl?.addEventListener('click', () => {
      const cycle: Record<string, string> = { 'HIGH': 'LOW', 'LOW': 'OFF', 'OFF': 'HIGH' };
      volumeState = cycle[volumeState] || 'HIGH';
      volumeEl?.setProperties({ text: volumeState });
    });
    this.settingsPanel?.getElementById('difficulty-value')?.addEventListener('click', () => {
      if (this.gameSystem.difficulty === 'normal') {
        this.gameSystem.difficulty = 'hard';
        this.settingsPanel?.getElementById('difficulty-value')?.setProperties({ text: 'HARD' });
      } else {
        this.gameSystem.difficulty = 'normal';
        this.settingsPanel?.getElementById('difficulty-value')?.setProperties({ text: 'NORMAL' });
      }
    });
    this.settingsPanel?.getElementById('btn-back')?.addEventListener('click', () => {
      this.showOnly('menu');
    });
  }

  private wireTutorialPanel() {
    this.tutorialPanel?.getElementById('btn-back')?.addEventListener('click', () => {
      this.showOnly('menu');
    });
  }

  private wireHighscorePanel() {
    this.highscorePanel?.getElementById('btn-back')?.addEventListener('click', () => {
      this.showOnly('menu');
    });
  }

  private wirePausePanel() {
    this.pausePanel?.getElementById('btn-resume')?.addEventListener('click', () => {
      this.gameSystem.resume();
      this.showOnly('hud');
    });
    this.pausePanel?.getElementById('btn-restart')?.addEventListener('click', () => {
      this.gameSystem.startGame();
      this.showOnly('hud');
    });
    this.pausePanel?.getElementById('btn-quit')?.addEventListener('click', () => {
      this.gameSystem.state = 'menu';
      this.showOnly('menu');
    });
  }

  private updateHighscoreDisplay() {
    const scores = this.gameSystem.highScores;
    for (let i = 0; i < 5; i++) {
      const scoreEl = this.highscorePanel?.getElementById(`score-${i + 1}`);
      if (scoreEl) {
        scoreEl.setProperties({ text: scores[i] !== undefined ? String(scores[i]) : '---' });
      }
    }
  }

  showOnly(panel: string) {
    if (this.menuPanel) this.menuPanel.visible = (panel === 'menu');
    if (this.hudPanel) this.hudPanel.visible = (panel === 'hud');
    if (this.gameOverPanel) this.gameOverPanel.visible = (panel === 'game_over');
    if (this.settingsPanel) this.settingsPanel.visible = (panel === 'settings');
    if (this.tutorialPanel) this.tutorialPanel.visible = (panel === 'tutorial');
    if (this.highscorePanel) this.highscorePanel.visible = (panel === 'highscore');
    if (this.pausePanel) this.pausePanel.visible = (panel === 'pause');
  }

  update(_delta: number, _time: number) {
    const gs = this.gameSystem;

    // State-driven panel switches
    if (gs.state !== this.lastState) {
      this.lastState = gs.state;
      switch (gs.state) {
        case 'menu':
          this.showOnly('menu');
          break;
        case 'placing':
        case 'cascading':
        case 'wave_complete':
          this.showOnly('hud');
          break;
        case 'game_over':
          this.updateGameOverPanel();
          this.showOnly('game_over');
          break;
        case 'paused':
          this.showOnly('pause');
          break;
      }
    }

    // Update HUD values only when changed
    if (gs.state === 'placing' || gs.state === 'cascading' || gs.state === 'wave_complete') {
      if (gs.score !== this.lastScore) {
        this.lastScore = gs.score;
        this.hudPanel?.getElementById('score')?.setProperties({ text: String(gs.score) });
      }
      if (gs.wave !== this.lastWave) {
        this.lastWave = gs.wave;
        this.hudPanel?.getElementById('wave')?.setProperties({ text: `${gs.wave + 1} / 8` });
      }
      const domCount = gs.dominoLimit - gs.dominoesPlaced;
      if (domCount !== this.lastDominoes || gs.selectedType !== this.lastType) {
        this.lastDominoes = domCount;
        this.lastType = gs.selectedType;
        this.hudPanel?.getElementById('domino-count')?.setProperties({
          text: `${domCount} [${TYPE_NAMES[gs.selectedType]}]`,
        });
      }
      const chainVal = this.dominoSystem.chainLength;
      if (chainVal !== this.lastChain) {
        this.lastChain = chainVal;
        this.hudPanel?.getElementById('chain-length')?.setProperties({ text: String(chainVal) });
      }
      const timeInt = Math.ceil(gs.timeRemaining);
      if (timeInt !== this.lastTime) {
        this.lastTime = timeInt;
        this.hudPanel?.getElementById('timer')?.setProperties({ text: String(timeInt) });
      }
    }
  }

  private updateGameOverPanel() {
    const gs = this.gameSystem;
    this.gameOverPanel?.getElementById('final-score')?.setProperties({ text: String(gs.score) });
    this.gameOverPanel?.getElementById('waves-completed')?.setProperties({ text: String(gs.wavesCompleted) });
    this.gameOverPanel?.getElementById('longest-chain')?.setProperties({ text: String(gs.longestChain) });
    this.gameOverPanel?.getElementById('targets-hit')?.setProperties({ text: String(gs.totalTargetsHit) });
  }
}
