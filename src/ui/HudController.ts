import type { TelemetryData } from '../physics';

export type CameraFocusMode = 'ship' | 'blackHole';

export interface RawFlightInput {
  joyX: number;
  joyY: number;
  boost: boolean;
}

export interface HudControllerOptions {
  container: HTMLElement;
  initialFocus: CameraFocusMode;
  onFocusChange: (mode: CameraFocusMode) => void;
}

const TELEMETRY_INTERVAL_MS = 100;
const ALERT_DURATION_MS = 2600;

export class HudController {
  public readonly rawInput: RawFlightInput = { joyX: 0, joyY: 0, boost: false };

  private readonly onFocusChange: (mode: CameraFocusMode) => void;
  private readonly root: HTMLDivElement;
  private readonly focusButton: HTMLButtonElement;
  private readonly velValue: HTMLSpanElement;
  private readonly distValue: HTMLSpanElement;
  private readonly timeValue: HTMLSpanElement;
  private readonly alertBanner: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly boostButton: HTMLButtonElement;

  private focusMode: CameraFocusMode;
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private joyMaxRadius = 40;
  private stickX = 0;
  private stickY = 0;

  private boostPointerId: number | null = null;
  private boostButtonHeld = false;
  private boostKeyHeld = false;

  private keyLeft = false;
  private keyRight = false;
  private keyUp = false;
  private keyDown = false;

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

    // Bottom-left virtual joystick
    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'hud-joystick';
    this.joystickBase.setAttribute('role', 'application');
    this.joystickBase.setAttribute('aria-label', 'Виртуальный джойстик управления');

    const axisH = document.createElement('span');
    axisH.className = 'hud-joystick__axis hud-joystick__axis--h';
    const axisV = document.createElement('span');
    axisV.className = 'hud-joystick__axis hud-joystick__axis--v';

    this.joystickKnob = document.createElement('div');
    this.joystickKnob.className = 'hud-joystick__knob';

    this.joystickBase.append(axisH, axisV, this.joystickKnob);

    // Bottom-right BOOST trigger
    this.boostButton = document.createElement('button');
    this.boostButton.type = 'button';
    this.boostButton.className = 'hud-boost-btn';
    this.boostButton.setAttribute('aria-label', 'Форсаж двигателя');
    this.boostButton.textContent = 'BOOST';

    controlsRow.append(this.joystickBase, this.boostButton);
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

  public resetControls(): void {
    this.joyPointerId = null;
    this.stickX = 0;
    this.stickY = 0;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    this.joystickBase.classList.remove('is-active');

    this.boostPointerId = null;
    this.boostButtonHeld = false;
    this.syncRawInput();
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

    this.joystickBase.removeEventListener('pointerdown', this.handleJoyPointerDown);
    this.joystickBase.removeEventListener('pointermove', this.handleJoyPointerMove);
    this.joystickBase.removeEventListener('pointerup', this.handleJoyPointerUp);
    this.joystickBase.removeEventListener('pointercancel', this.handleJoyPointerUp);
    this.joystickBase.removeEventListener('lostpointercapture', this.handleJoyPointerUp);

    this.boostButton.removeEventListener('pointerdown', this.handleBoostPointerDown);
    this.boostButton.removeEventListener('pointerup', this.handleBoostPointerUp);
    this.boostButton.removeEventListener('pointercancel', this.handleBoostPointerUp);
    this.boostButton.removeEventListener('lostpointercapture', this.handleBoostPointerUp);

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

    this.joystickBase.addEventListener('pointerdown', this.handleJoyPointerDown);
    this.joystickBase.addEventListener('pointermove', this.handleJoyPointerMove);
    this.joystickBase.addEventListener('pointerup', this.handleJoyPointerUp);
    this.joystickBase.addEventListener('pointercancel', this.handleJoyPointerUp);
    this.joystickBase.addEventListener('lostpointercapture', this.handleJoyPointerUp);

    this.boostButton.addEventListener('pointerdown', this.handleBoostPointerDown);
    this.boostButton.addEventListener('pointerup', this.handleBoostPointerUp);
    this.boostButton.addEventListener('pointercancel', this.handleBoostPointerUp);
    this.boostButton.addEventListener('lostpointercapture', this.handleBoostPointerUp);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private syncFocusButtonLabel(): void {
    this.focusButton.textContent =
      this.focusMode === 'ship' ? 'ФОКУС: КОРАБЛЬ' : 'ФОКУС: ЧЕРНАЯ ДЫРА';
  }

  private updateJoystickFromClient(clientX: number, clientY: number): void {
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxR = this.joyMaxRadius;

    let clampedX = dx;
    let clampedY = dy;
    if (dist > maxR && dist > 0.0001) {
      const scale = maxR / dist;
      clampedX = dx * scale;
      clampedY = dy * scale;
    }

    this.joystickKnob.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0px)`;
    this.stickX = clampedX / maxR;
    this.stickY = -clampedY / maxR;
    this.syncRawInput();
  }

  private syncRawInput(): void {
    const keyX = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
    const keyY = (this.keyUp ? 1 : 0) - (this.keyDown ? 1 : 0);

    let x = this.stickX + keyX;
    let y = this.stickY + keyY;
    const mag = Math.sqrt(x * x + y * y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }

    this.rawInput.joyX = x;
    this.rawInput.joyY = y;
    this.rawInput.boost = this.boostButtonHeld || this.boostKeyHeld;
    this.boostButton.classList.toggle('is-active', this.rawInput.boost);
  }

  private readonly handleFocusClick = (): void => {
    this.focusMode = this.focusMode === 'ship' ? 'blackHole' : 'ship';
    this.syncFocusButtonLabel();
    this.onFocusChange(this.focusMode);
  };

  private readonly handleJoyPointerDown = (event: PointerEvent): void => {
    if (this.joyPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.joyPointerId = event.pointerId;
    try {
      this.joystickBase.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }

    const rect = this.joystickBase.getBoundingClientRect();
    this.joyCenterX = rect.left + rect.width * 0.5;
    this.joyCenterY = rect.top + rect.height * 0.5;
    this.joyMaxRadius = Math.max(24, rect.width * 0.34);

    this.joystickBase.classList.add('is-active');
    this.updateJoystickFromClient(event.clientX, event.clientY);
  };

  private readonly handleJoyPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.joyPointerId) {
      return;
    }
    event.preventDefault();
    this.updateJoystickFromClient(event.clientX, event.clientY);
  };

  private readonly handleJoyPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.joyPointerId) {
      return;
    }
    this.joyPointerId = null;
    this.stickX = 0;
    this.stickY = 0;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    this.joystickBase.classList.remove('is-active');
    this.syncRawInput();
  };

  private readonly handleBoostPointerDown = (event: PointerEvent): void => {
    if (this.boostPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.boostPointerId = event.pointerId;
    try {
      this.boostButton.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    this.boostButtonHeld = true;
    this.syncRawInput();
  };

  private readonly handleBoostPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.boostPointerId) {
      return;
    }
    this.boostPointerId = null;
    this.boostButtonHeld = false;
    this.syncRawInput();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyA' || event.code === 'ArrowLeft') {
      this.keyLeft = true;
      this.syncRawInput();
    } else if (event.code === 'KeyD' || event.code === 'ArrowRight') {
      this.keyRight = true;
      this.syncRawInput();
    } else if (event.code === 'KeyW' || event.code === 'ArrowUp') {
      this.keyUp = true;
      this.syncRawInput();
    } else if (event.code === 'KeyS' || event.code === 'ArrowDown') {
      this.keyDown = true;
      this.syncRawInput();
    } else if (
      event.code === 'ShiftLeft' ||
      event.code === 'ShiftRight' ||
      event.code === 'Space'
    ) {
      if (event.code === 'Space') {
        event.preventDefault();
      }
      this.boostKeyHeld = true;
      this.syncRawInput();
    } else if (event.code === 'KeyC' && !event.repeat) {
      this.handleFocusClick();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'KeyA' || event.code === 'ArrowLeft') {
      this.keyLeft = false;
      this.syncRawInput();
    } else if (event.code === 'KeyD' || event.code === 'ArrowRight') {
      this.keyRight = false;
      this.syncRawInput();
    } else if (event.code === 'KeyW' || event.code === 'ArrowUp') {
      this.keyUp = false;
      this.syncRawInput();
    } else if (event.code === 'KeyS' || event.code === 'ArrowDown') {
      this.keyDown = false;
      this.syncRawInput();
    } else if (
      event.code === 'ShiftLeft' ||
      event.code === 'ShiftRight' ||
      event.code === 'Space'
    ) {
      this.boostKeyHeld = false;
      this.syncRawInput();
    }
  };
}
