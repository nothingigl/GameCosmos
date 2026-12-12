import type { ShipControlInput, TelemetryData } from '../physics';

export type CameraFocusMode = 'ship' | 'blackHole';

export interface HudControllerOptions {
  container: HTMLElement;
  initialFocus: CameraFocusMode;
  onFocusChange: (mode: CameraFocusMode) => void;
}

const TELEMETRY_INTERVAL_MS = 100;
const ALERT_DURATION_MS = 2600;

export class HudController {
  public readonly input: ShipControlInput = { turn: 0, throttle: 0 };

  private readonly onFocusChange: (mode: CameraFocusMode) => void;
  private readonly root: HTMLDivElement;
  private readonly focusButton: HTMLButtonElement;
  private readonly velValue: HTMLSpanElement;
  private readonly distValue: HTMLSpanElement;
  private readonly timeValue: HTMLSpanElement;
  private readonly alertBanner: HTMLDivElement;
  private readonly leftButton: HTMLButtonElement;
  private readonly rightButton: HTMLButtonElement;
  private readonly throttleValueLabel: HTMLSpanElement;
  private readonly throttleSlider: HTMLInputElement;
  private readonly throttleCutButton: HTMLButtonElement;

  private focusMode: CameraFocusMode;
  private leftButtonHeld = false;
  private rightButtonHeld = false;
  private leftKeyHeld = false;
  private rightKeyHeld = false;
  private lastTelemetryMs = 0;
  private lastVelText = '';
  private lastDistText = '';
  private lastTimeText = '';
  private lastTimeState: 'norm' | 'warn' | 'crit' = 'norm';
  private alertTimerId: number | null = null;
  private isDisposed = false;

  constructor(options: HudControllerOptions) {
    this.onFocusChange = options.onFocusChange;
    this.focusMode = options.initialFocus;

    this.root = document.createElement('div');
    this.root.className = 'hud-root';

    // Top telemetry panel
    const telemetryBar = document.createElement('div');
    telemetryBar.className = 'hud-telemetry';

    const velCell = this.createTelemetryCell('VEL', '0.00 u/s');
    this.velValue = velCell.valueEl;

    const distCell = this.createTelemetryCell('DIST', '0.00');
    this.distValue = distCell.valueEl;

    this.timeValue = document.createElement('span');
    this.timeValue.className = 'hud-telemetry__time hud-time--norm';
    this.timeValue.textContent = 'TIME: 1.00x';

    const timeCell = document.createElement('div');
    timeCell.className = 'hud-telemetry__cell hud-telemetry__cell--time';
    timeCell.appendChild(this.timeValue);

    telemetryBar.append(velCell.cellEl, distCell.cellEl, timeCell);

    // Top-right camera focus toggle button
    this.focusButton = document.createElement('button');
    this.focusButton.type = 'button';
    this.focusButton.className = 'hud-focus-btn';
    this.syncFocusButtonLabel();

    // Event horizon reset alert toast
    this.alertBanner = document.createElement('div');
    this.alertBanner.className = 'hud-alert';
    this.alertBanner.setAttribute('role', 'status');
    this.alertBanner.setAttribute('aria-live', 'polite');
    this.alertBanner.textContent = 'ГОРИЗОНТ СОБЫТИЙ ПЕРЕСЕЧЕН — ВОЗВРАТ НА ОРБИТУ';

    // Bottom touch controls row
    const controlsRow = document.createElement('div');
    controlsRow.className = 'hud-controls';

    // Bottom-left rotation buttons
    const rotateGroup = document.createElement('div');
    rotateGroup.className = 'hud-rotate-group';

    this.leftButton = document.createElement('button');
    this.leftButton.type = 'button';
    this.leftButton.className = 'hud-btn hud-btn--rotate';
    this.leftButton.setAttribute('aria-label', 'Поворот влево');
    this.leftButton.textContent = '↺';

    this.rightButton = document.createElement('button');
    this.rightButton.type = 'button';
    this.rightButton.className = 'hud-btn hud-btn--rotate';
    this.rightButton.setAttribute('aria-label', 'Поворот вправо');
    this.rightButton.textContent = '↻';

    rotateGroup.append(this.leftButton, this.rightButton);

    // Bottom-right vertical throttle slider + 0% quick cut
    const throttleGroup = document.createElement('div');
    throttleGroup.className = 'hud-throttle-group';

    this.throttleValueLabel = document.createElement('span');
    this.throttleValueLabel.className = 'hud-throttle__readout';
    this.throttleValueLabel.textContent = 'THR 0%';

    this.throttleSlider = document.createElement('input');
    this.throttleSlider.type = 'range';
    this.throttleSlider.className = 'hud-throttle__slider';
    this.throttleSlider.min = '0';
    this.throttleSlider.max = '100';
    this.throttleSlider.step = '1';
    this.throttleSlider.value = '0';
    this.throttleSlider.setAttribute('aria-label', 'Тяга двигателя');
    this.throttleSlider.setAttribute('aria-valuetext', '0%');
    this.syncThrottleVisuals(0);

    this.throttleCutButton = document.createElement('button');
    this.throttleCutButton.type = 'button';
    this.throttleCutButton.className = 'hud-btn hud-btn--cut';
    this.throttleCutButton.setAttribute('aria-label', 'Сбросить тягу в 0%');
    this.throttleCutButton.textContent = '0%';

    throttleGroup.append(
      this.throttleValueLabel,
      this.throttleSlider,
      this.throttleCutButton
    );

    controlsRow.append(rotateGroup, throttleGroup);
    this.root.append(telemetryBar, this.focusButton, this.alertBanner, controlsRow);
    options.container.appendChild(this.root);

    this.bindEvents();
  }

  public updateTelemetry(data: TelemetryData, nowMs: number): void {
    if (this.isDisposed) {
      return;
    }
    if (this.lastTelemetryMs !== 0 && nowMs - this.lastTelemetryMs < TELEMETRY_INTERVAL_MS) {
      return;
    }
    this.lastTelemetryMs = nowMs;

    const velText = `${data.speed.toFixed(2)} u/s`;
    if (velText !== this.lastVelText) {
      this.velValue.textContent = velText;
      this.lastVelText = velText;
    }

    const distText = data.distance.toFixed(2);
    if (distText !== this.lastDistText) {
      this.distValue.textContent = distText;
      this.lastDistText = distText;
    }

    const timeText = `TIME: ${data.timeDilation.toFixed(2)}x`;
    if (timeText !== this.lastTimeText) {
      this.timeValue.textContent = timeText;
      this.lastTimeText = timeText;
    }

    const nextState: 'norm' | 'warn' | 'crit' =
      data.timeDilation < 0.5 ? 'crit' : data.timeDilation < 0.75 ? 'warn' : 'norm';
    if (nextState !== this.lastTimeState) {
      this.timeValue.classList.remove(`hud-time--${this.lastTimeState}`);
      this.timeValue.classList.add(`hud-time--${nextState}`);
      this.lastTimeState = nextState;
    }
  }

  public showHorizonResetAlert(): void {
    if (this.isDisposed) {
      return;
    }
    if (this.alertTimerId !== null) {
      window.clearTimeout(this.alertTimerId);
    }
    this.alertBanner.classList.add('is-visible');
    this.alertTimerId = window.setTimeout(() => {
      this.alertBanner.classList.remove('is-visible');
      this.alertTimerId = null;
    }, ALERT_DURATION_MS);
  }

  public resetThrottle(): void {
    this.setThrottlePercent(0);
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;

    if (this.alertTimerId !== null) {
      window.clearTimeout(this.alertTimerId);
      this.alertTimerId = null;
    }

    this.focusButton.removeEventListener('click', this.handleFocusClick);
    this.throttleSlider.removeEventListener('input', this.handleSliderInput);
    this.throttleCutButton.removeEventListener('click', this.handleThrottleCut);

    this.leftButton.removeEventListener('pointerdown', this.handleLeftPointerDown);
    this.leftButton.removeEventListener('pointerup', this.handleLeftPointerUp);
    this.leftButton.removeEventListener('pointercancel', this.handleLeftPointerUp);
    this.leftButton.removeEventListener('lostpointercapture', this.handleLeftPointerUp);

    this.rightButton.removeEventListener('pointerdown', this.handleRightPointerDown);
    this.rightButton.removeEventListener('pointerup', this.handleRightPointerUp);
    this.rightButton.removeEventListener('pointercancel', this.handleRightPointerUp);
    this.rightButton.removeEventListener('lostpointercapture', this.handleRightPointerUp);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    this.root.remove();
  }

  private createTelemetryCell(
    label: string,
    initialValue: string
  ): { cellEl: HTMLDivElement; valueEl: HTMLSpanElement } {
    const cellEl = document.createElement('div');
    cellEl.className = 'hud-telemetry__cell';

    const labelEl = document.createElement('span');
    labelEl.className = 'hud-telemetry__label';
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'hud-telemetry__value';
    valueEl.textContent = initialValue;

    cellEl.append(labelEl, valueEl);
    return { cellEl, valueEl };
  }

  private bindEvents(): void {
    this.focusButton.addEventListener('click', this.handleFocusClick);
    this.throttleSlider.addEventListener('input', this.handleSliderInput);
    this.throttleCutButton.addEventListener('click', this.handleThrottleCut);

    this.leftButton.addEventListener('pointerdown', this.handleLeftPointerDown);
    this.leftButton.addEventListener('pointerup', this.handleLeftPointerUp);
    this.leftButton.addEventListener('pointercancel', this.handleLeftPointerUp);
    this.leftButton.addEventListener('lostpointercapture', this.handleLeftPointerUp);

    this.rightButton.addEventListener('pointerdown', this.handleRightPointerDown);
    this.rightButton.addEventListener('pointerup', this.handleRightPointerUp);
    this.rightButton.addEventListener('pointercancel', this.handleRightPointerUp);
    this.rightButton.addEventListener('lostpointercapture', this.handleRightPointerUp);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private syncFocusButtonLabel(): void {
    this.focusButton.textContent =
      this.focusMode === 'ship' ? 'ФОКУС: КОРАБЛЬ' : 'ФОКУС: ЧЕРНАЯ ДЫРА';
  }

  private syncTurnInput(): void {
    const leftActive = this.leftButtonHeld || this.leftKeyHeld;
    const rightActive = this.rightButtonHeld || this.rightKeyHeld;
    this.input.turn = (leftActive ? 1 : 0) - (rightActive ? 1 : 0);
    this.leftButton.classList.toggle('is-active', leftActive);
    this.rightButton.classList.toggle('is-active', rightActive);
  }

  private setThrottlePercent(percent: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    this.input.throttle = clamped * 0.01;
    this.throttleSlider.value = String(clamped);
    this.syncThrottleVisuals(clamped);
  }

  private syncThrottleVisuals(percent: number): void {
    this.throttleSlider.style.setProperty('--attr-min', this.throttleSlider.min || '0');
    this.throttleSlider.style.setProperty('--attr-max', this.throttleSlider.max || '100');
    this.throttleSlider.style.setProperty('--control-value', String(percent));
    this.throttleSlider.setAttribute('aria-valuetext', `${percent}%`);
    this.throttleValueLabel.textContent = `THR ${percent}%`;
  }

  private readonly handleFocusClick = (): void => {
    this.focusMode = this.focusMode === 'ship' ? 'blackHole' : 'ship';
    this.syncFocusButtonLabel();
    this.onFocusChange(this.focusMode);
  };

  private readonly handleSliderInput = (): void => {
    const numeric = Number(this.throttleSlider.value);
    const clamped = Number.isFinite(numeric)
      ? Math.max(0, Math.min(100, Math.round(numeric)))
      : 0;
    this.input.throttle = clamped * 0.01;
    this.syncThrottleVisuals(clamped);
  };

  private readonly handleThrottleCut = (): void => {
    this.setThrottlePercent(0);
  };

  private readonly handleLeftPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    try {
      this.leftButton.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    this.leftButtonHeld = true;
    this.syncTurnInput();
  };

  private readonly handleLeftPointerUp = (): void => {
    if (!this.leftButtonHeld) {
      return;
    }
    this.leftButtonHeld = false;
    this.syncTurnInput();
  };

  private readonly handleRightPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    try {
      this.rightButton.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    this.rightButtonHeld = true;
    this.syncTurnInput();
  };

  private readonly handleRightPointerUp = (): void => {
    if (!this.rightButtonHeld) {
      return;
    }
    this.rightButtonHeld = false;
    this.syncTurnInput();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyA' || event.code === 'ArrowLeft') {
      this.leftKeyHeld = true;
      this.syncTurnInput();
    } else if (event.code === 'KeyD' || event.code === 'ArrowRight') {
      this.rightKeyHeld = true;
      this.syncTurnInput();
    } else if (
      (event.code === 'KeyW' || event.code === 'ArrowUp') &&
      document.activeElement !== this.throttleSlider
    ) {
      this.setThrottlePercent(Math.round(this.input.throttle * 100) + 5);
    } else if (
      (event.code === 'KeyS' || event.code === 'ArrowDown') &&
      document.activeElement !== this.throttleSlider
    ) {
      this.setThrottlePercent(Math.round(this.input.throttle * 100) - 5);
    } else if ((event.code === 'KeyX' || event.code === 'Space') && !event.repeat) {
      event.preventDefault();
      this.setThrottlePercent(0);
    } else if (event.code === 'KeyC' && !event.repeat) {
      this.handleFocusClick();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'KeyA' || event.code === 'ArrowLeft') {
      this.leftKeyHeld = false;
      this.syncTurnInput();
    } else if (event.code === 'KeyD' || event.code === 'ArrowRight') {
      this.rightKeyHeld = false;
      this.syncTurnInput();
    }
  };
}
