import { World } from '@iwsdk/core';
import project from 'virtual:iwsdk-project';
import { EnvironmentSystem } from './environment';
import { DominoSystem } from './domino-system';
import { GameSystem } from './game-system';
import { UISystem } from './ui-system';
import { AudioSystem } from './audio-system';
import { InputSystem } from './input-system';

const container = document.getElementById('scene-container') as HTMLDivElement;

World.create(container, {
  ...project,
  xr: { offer: 'once' },
}).then((world) => {
  world.registerSystem(EnvironmentSystem);
  world.registerSystem(DominoSystem);
  world.registerSystem(GameSystem);
  world.registerSystem(AudioSystem);
  world.registerSystem(UISystem);
  world.registerSystem(InputSystem);
});
