import './style.css';
import { SoundSynth } from './audio/SoundSynth';
import { ProgressStore } from './game/ProgressStore';
import { SpaceScene } from './scene/SpaceScene';
import { ExpeditionModal } from './ui/ExpeditionModal';
import { FpsCounter } from './ui/FpsCounter';
import { HudController } from './ui/HudController';

const appContainer = document.querySelector<HTMLElement>('#app');
if (!appContainer) {
  throw new Error('Root element #app not found');
}

const initialFocus = 'ship';
const progressStore = new ProgressStore();
const soundSynth = new SoundSynth();
const fpsCounter = new FpsCounter(appContainer);

let spaceScene: SpaceScene | null = null;

const modal = new ExpeditionModal({
  container: appContainer,
  progressStore,
  soundSynth,
  onOpenChange: (isOpen) => {
    spaceScene?.setPaused(isOpen);
    if (isOpen) {
      hud.resetControls();
    }
  },
  onProgressReset: () => {
    hud.showAlert('ПРОГРЕСС СБРОШЕН', 'info');
  },
});

const hud = new HudController({
  container: appContainer,
  initialFocus,
  onFocusChange: (mode) => {
    spaceScene?.setFocusMode(mode);
  },
  onJournalOpen: () => {
    modal.open();
  },
  onUserGesture: () => {
    soundSynth.unlock();
  },
});

const syncHudSummary = (): void => {
  hud.updateProgressSummary(
    progressStore.getScannedCount(),
    progressStore.getTotalSignals(),
    progressStore.getDataPoints()
  );
};

syncHudSummary();
progressStore.subscribe(() => {
  syncHudSummary();
  spaceScene?.syncProgressVisuals();
});

spaceScene = new SpaceScene({
  container: appContainer,
  progressStore,
  initialFocusMode: initialFocus,
  getRawInput: () => hud.rawInput,
  onTelemetry: (data, nowMs) => hud.updateTelemetry(data, nowMs),
  onScanHud: (scanState) => hud.updateScanState(scanState),
  onNavMarker: (navState) => hud.updateNavMarker(navState),
  onSignalScanned: (signal) => {
    if (progressStore.markScanned(signal.id, signal.dataReward)) {
      soundSynth.playScanComplete();
      hud.showAlert(
        `СИГНАЛ ИЗУЧЕН: ${signal.name} (+${signal.dataReward} DATA)`,
        'info'
      );
    }
  },
  onHorizonReset: () => {
    hud.resetControls();
    hud.showAlert('ГОРИЗОНТ СОБЫТИЙ ПЕРЕСЕЧЕН — ВОЗВРАТ НА ОРБИТУ', 'danger');
  },
  onFrame: (nowMs) => fpsCounter.tick(nowMs),
  onVisibilityReset: () => fpsCounter.reset(),
});

spaceScene.start();
