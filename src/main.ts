import './style.css';
import { SpaceScene } from './scene/SpaceScene';
import { FpsCounter } from './ui/FpsCounter';

const appContainer = document.querySelector<HTMLElement>('#app');
if (!appContainer) {
  throw new Error('Root element #app not found');
}

const fpsCounter = new FpsCounter(appContainer);
const spaceScene = new SpaceScene({
  container: appContainer,
  onFrame: (nowMs) => fpsCounter.tick(nowMs),
  onVisibilityReset: () => fpsCounter.reset(),
});

spaceScene.start();
