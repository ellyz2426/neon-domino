import { createComponent, Types, defineComponents } from '@iwsdk/core';

export const DominoState = createComponent('DominoState', {
  isFalling: { type: Types.Boolean, default: false },
  hasFallen: { type: Types.Boolean, default: false },
  fallAngle: { type: Types.Float32, default: 0 },
  fallDirX: { type: Types.Float32, default: 0 },
  fallDirZ: { type: Types.Float32, default: 1 },
  dominoType: { type: Types.Int8, default: 0 },
  colorIndex: { type: Types.Int8, default: 0 },
  placedOrder: { type: Types.Int32, default: 0 },
  gridX: { type: Types.Float32, default: 0 },
  gridZ: { type: Types.Float32, default: 0 },
});

export const TargetZone = createComponent('TargetZone', {
  isHit: { type: Types.Boolean, default: false },
  points: { type: Types.Int32, default: 100 },
  pulsePhase: { type: Types.Float32, default: 0 },
});

export const GhostDomino = createComponent('GhostDomino', {
  active: { type: Types.Boolean, default: false },
});

export const ChainParticle = createComponent('ChainParticle', {
  lifetime: { type: Types.Float32, default: 0 },
  maxLifetime: { type: Types.Float32, default: 1 },
  velocityX: { type: Types.Float32, default: 0 },
  velocityY: { type: Types.Float32, default: 0 },
  velocityZ: { type: Types.Float32, default: 0 },
});

export default defineComponents([
  DominoState,
  TargetZone,
  GhostDomino,
  ChainParticle,
]);
