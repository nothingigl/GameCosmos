import './style.css';
import { SpaceScene } from './scene/SpaceScene';
import { FpsCounter } from './ui/FpsCounter';
import { HudController } from './ui/HudController';

const appContainer = document.querySelector<HTMLElement>('#app');
if (!appContainer) {
  throw new Error('Root element #app not found');
}

const initialFocus = 'ship';
const fpsCounter = new FpsCounter(appContainer);

let spaceScene: SpaceScene | null = null;

const hud = new HudController({
  container: appContainer,
  initialFocus,
  onFocusChange: (mode) => {
    spaceScene?.setFocusMode(mode);
  },
});

spaceScene = new SpaceScene({
  container: appContainer,
  initialFocusMode: initialFocus,
  getControlInput: () => hud.input,
  onTelemetry: (data, nowMs) => hud.updateTelemetry(data, nowMs),
  onHorizonReset: () => {
    hud.resetThrottle();
    hud.showHorizonResetAlert();
  },
  onFrame: (nowMs) => fpsCounter.tick(nowMs),
  onVisibilityReset: () => fpsCounter.reset(),
});

spaceScene.start();
