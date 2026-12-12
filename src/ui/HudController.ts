import type { ScanHudState } from '../objects/SignalManager';
import type { TelemetryData } from '../physics';

export type CameraFocusMode = 'ship' | 'blackHole';

export interface RawFlightInput {
  joyX: number;
  joyY: number;
  boost: boolean;
  scan: boolean;
}

export interface NavMarkerState {
  visible: boolean;
  x: number;
  y: number;
  angleRad: number;
  distance: number;
}

export interface HudControllerOptions {
  container: HTMLElement;
  initialFocus: CameraFocusMode;
  onFocusChange: (mode: CameraFocusMode) => void;
  onJournalOpen: () => void;
  onUserGesture?: () => void;
}

const TELEMETRY_INTERVAL_MS = 100;
const ALERT_DURATION_MS = 2800;
const SCAN_RING_RADIUS = 35;
const SCAN_RING_CIRCUMFERENCE = 2 * Math.PI * SCAN_RING_RADIUS;
const SVG_NS = 'http://www.w3.org/2000/svg';

export class HudController {
  public readonly rawInput: RawFlightInput = {
    joyX: 0,
    joyY: 0,
    boost: false,
    scan: false,
  };

  private readonly onFocusChange: (mode: CameraFocusMode) => void;
  private readonly onJournalOpen: () => void;
  private readonly onUserGesture?: () => void;

  private readonly root: HTMLDivElement;
  private readonly journalButton: HTMLButtonElement;
  private readonly focusButton: HTMLButtonElement;
  private readonly velValue: HTMLSpanElement;
  private readonly distValue: HTMLSpanElement;
  private readonly timeValue: HTMLSpanElement;
  private readonly alertBanner: HTMLDivElement;

  private readonly navMarkerEl: HTMLDivElement;
  private readonly navArrowEl: HTMLDivElement;
  private readonly navDistEl: HTMLSpanElement;

  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly scanButton: HTMLButtonElement;
  private readonly scanProgressCircle: SVGCircleElement;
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

  private scanPointerId: number | null = null;
  private scanButtonHeld = false;
  private scanKeyHeld = false;

  private keyLeft = false;
  private keyRight = false;
  private keyUp = false;
  private keyDown = false;

  private lastTelemetryMs = 0;
  private lastVelText = '';
  private lastDistText = '';
  private lastTimeText = '';
  private lastTimeState: 'norm' | 'warn' | 'crit' = 'norm';

  private lastNavVisible = false;
  private lastNavDistText = '';
  private lastScanInRange = false;
  private lastScanActive = false;
  private lastScanOffset = SCAN_RING_CIRCUMFERENCE;

  private gestureUnlocked = false;
  private alertTimerId: number | null = null;
  private isDisposed = false;

  constructor(options: HudControllerOptions) {
    this.onFocusChange = options.onFocusChange;
    this.onJournalOpen = options.onJournalOpen;
    this.onUserGesture = options.onUserGesture;
    this.focusMode = options.initialFocus;

    this.root = document.createElement('div');
    this.root.className = 'hud-root';

    // Top-right Journal / Upgrades button
    this.journalButton = document.createElement('button');
    this.journalButton.type = 'button';
    this.journalButton.className = 'hud-journal-btn';
    this.journalButton.textContent = 'ЖУРНАЛ 0/6 · 0 DATA';

    // Secondary top row (centered on desktop, row 2 on mobile)
    const topSecondary = document.createElement('div');
    topSecondary.className = 'hud-top-secondary';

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

    this.focusButton = document.createElement('button');
    this.focusButton.type = 'button';
    this.focusButton.className = 'hud-focus-btn';
    this.syncFocusButtonLabel();

    topSecondary.append(telemetryBar, this.focusButton);

    // Notification toast (horizon reset & signal scanned)
    this.alertBanner = document.createElement('div');
    this.alertBanner.className = 'hud-alert hud-alert--info';
    this.alertBanner.setAttribute('role', 'status');
    this.alertBanner.setAttribute('aria-live', 'polite');

    // Screen-edge navigation marker
    this.navMarkerEl = document.createElement('div');
    this.navMarkerEl.className = 'hud-nav-marker';

    this.navArrowEl = document.createElement('div');
    this.navArrowEl.className = 'hud-nav-marker__arrow';
    const arrowSvg = document.createElementNS(SVG_NS, 'svg');
    arrowSvg.setAttribute('viewBox', '0 0 24 24');
    arrowSvg.setAttribute('aria-hidden', 'true');
    const arrowPath = document.createElementNS(SVG_NS, 'path');
    arrowPath.setAttribute('d', 'M4 12 L18 5 L14 12 L18 19 Z');
    // Flip to point right (+X at 0 rad)
    arrowPath.setAttribute('d', 'M20 12 L6 5 L10 12 L6 19 Z');
    arrowSvg.appendChild(arrowPath);
    this.navArrowEl.appendChild(arrowSvg);

    this.navDistEl = document.createElement('span');
    this.navDistEl.className = 'hud-nav-marker__dist';
    this.navDistEl.textContent = '';

    this.navMarkerEl.append(this.navArrowEl, this.navDistEl);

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

    // Bottom-right action triggers: SCAN + BOOST
    const rightActions = document.createElement('div');
    rightActions.className = 'hud-right-actions';

    this.scanButton = document.createElement('button');
    this.scanButton.type = 'button';
    this.scanButton.className = 'hud-scan-btn is-standby';
    this.scanButton.setAttribute('aria-label', 'Сканировать аномалию (клавиша E)');

    const ringSvg = document.createElementNS(SVG_NS, 'svg');
    ringSvg.setAttribute('class', 'hud-scan-ring');
    ringSvg.setAttribute('viewBox', '0 0 80 80');
    ringSvg.setAttribute('aria-hidden', 'true');

    const trackCircle = document.createElementNS(SVG_NS, 'circle');
    trackCircle.setAttribute('class', 'hud-scan-ring__track');
    trackCircle.setAttribute('cx', '40');
    trackCircle.setAttribute('cy', '40');
    trackCircle.setAttribute('r', String(SCAN_RING_RADIUS));

    this.scanProgressCircle = document.createElementNS(SVG_NS, 'circle');
    this.scanProgressCircle.setAttribute('class', 'hud-scan-ring__progress');
    this.scanProgressCircle.setAttribute('cx', '40');
    this.scanProgressCircle.setAttribute('cy', '40');
    this.scanProgressCircle.setAttribute('r', String(SCAN_RING_RADIUS));
    this.scanProgressCircle.style.strokeDasharray = `${SCAN_RING_CIRCUMFERENCE}`;
    this.scanProgressCircle.style.strokeDashoffset = `${SCAN_RING_CIRCUMFERENCE}`;

    ringSvg.append(trackCircle, this.scanProgressCircle);

    const scanLabel = document.createElement('span');
    scanLabel.className = 'hud-scan-btn__label';
    scanLabel.textContent = 'SCAN';

    this.scanButton.append(ringSvg, scanLabel);

    this.boostButton = document.createElement('button');
    this.boostButton.type = 'button';
    this.boostButton.className = 'hud-boost-btn';
    this.boostButton.setAttribute('aria-label', 'Форсаж двигателя');
    this.boostButton.textContent = 'BOOST';

    rightActions.append(this.scanButton, this.boostButton);
    controlsRow.append(this.joystickBase, rightActions);

    this.root.append(
      this.journalButton,
      topSecondary,
      this.alertBanner,
      this.navMarkerEl,
      controlsRow
    );
    options.container.appendChild(this.root);

    this.bindEvents();
  }

  public updateProgressSummary(
    scanned: number,
    total: number,
    dataPoints: number
  ): void {
    this.journalButton.textContent = `ЖУРНАЛ ${scanned}/${total} · ${dataPoints} DATA`;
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

  public updateScanState(state: ScanHudState): void {
    if (this.isDisposed) {
      return;
    }
    if (state.inRange !== this.lastScanInRange) {
      this.lastScanInRange = state.inRange;
      this.scanButton.classList.toggle('is-ready', state.inRange);
      this.scanButton.classList.toggle('is-standby', !state.inRange);
    }

    const active = state.inRange && state.isScanning;
    if (active !== this.lastScanActive) {
      this.lastScanActive = active;
      this.scanButton.classList.toggle('is-scanning', active);
    }

    const offset = SCAN_RING_CIRCUMFERENCE * (1 - state.progress);
    if (Math.abs(offset - this.lastScanOffset) > 0.35) {
      this.lastScanOffset = offset;
      this.scanProgressCircle.style.strokeDashoffset = `${offset.toFixed(1)}`;
    }
  }

  public updateNavMarker(state: NavMarkerState): void {
    if (this.isDisposed) {
      return;
    }
    if (state.visible !== this.lastNavVisible) {
      this.lastNavVisible = state.visible;
      this.navMarkerEl.classList.toggle('is-visible', state.visible);
    }
    if (!state.visible) {
      return;
    }

    this.navMarkerEl.style.transform = `translate3d(${state.x.toFixed(1)}px, ${state.y.toFixed(1)}px, 0px)`;
    const deg = (state.angleRad * 180) / Math.PI;
    this.navArrowEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;

    const distText = `${state.distance.toFixed(0)}`;
    if (distText !== this.lastNavDistText) {
      this.lastNavDistText = distText;
      this.navDistEl.textContent = distText;
    }
  }

  public showAlert(message: string, variant: 'danger' | 'info' = 'info'): void {
    if (this.isDisposed) {
      return;
    }
    if (this.alertTimerId !== null) {
      window.clearTimeout(this.alertTimerId);
    }
    this.alertBanner.textContent = message;
    this.alertBanner.classList.remove('hud-alert--danger', 'hud-alert--info');
    this.alertBanner.classList.add(`hud-alert--${variant}`, 'is-visible');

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

    this.scanPointerId = null;
    this.scanButtonHeld = false;

    this.keyLeft = false;
    this.keyRight = false;
    this.keyUp = false;
    this.keyDown = false;
    this.boostKeyHeld = false;
    this.scanKeyHeld = false;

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

    this.journalButton.removeEventListener('click', this.handleJournalClick);
    this.focusButton.removeEventListener('click', this.handleFocusClick);

    this.joystickBase.removeEventListener('pointerdown', this.handleJoyPointerDown);
    this.joystickBase.removeEventListener('pointermove', this.handleJoyPointerMove);
    this.joystickBase.removeEventListener('pointerup', this.handleJoyPointerUp);
    this.joystickBase.removeEventListener('pointercancel', this.handleJoyPointerUp);
    this.joystickBase.removeEventListener('lostpointercapture', this.handleJoyPointerUp);

    this.scanButton.removeEventListener('pointerdown', this.handleScanPointerDown);
    this.scanButton.removeEventListener('pointerup', this.handleScanPointerUp);
    this.scanButton.removeEventListener('pointercancel', this.handleScanPointerUp);
    this.scanButton.removeEventListener('lostpointercapture', this.handleScanPointerUp);

    this.boostButton.removeEventListener('pointerdown', this.handleBoostPointerDown);
    this.boostButton.removeEventListener('pointerup', this.handleBoostPointerUp);
    this.boostButton.removeEventListener('pointercancel', this.handleBoostPointerUp);
    this.boostButton.removeEventListener('lostpointercapture', this.handleBoostPointerUp);

    window.removeEventListener('pointerdown', this.handleAnyUserGesture);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    this.root.remove();
  }

  private notifyGestureOnce(): void {
    if (!this.gestureUnlocked) {
      this.gestureUnlocked = true;
      this.onUserGesture?.();
    }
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
    this.journalButton.addEventListener('click', this.handleJournalClick);
    this.focusButton.addEventListener('click', this.handleFocusClick);

    this.joystickBase.addEventListener('pointerdown', this.handleJoyPointerDown);
    this.joystickBase.addEventListener('pointermove', this.handleJoyPointerMove);
    this.joystickBase.addEventListener('pointerup', this.handleJoyPointerUp);
    this.joystickBase.addEventListener('pointercancel', this.handleJoyPointerUp);
    this.joystickBase.addEventListener('lostpointercapture', this.handleJoyPointerUp);

    this.scanButton.addEventListener('pointerdown', this.handleScanPointerDown);
    this.scanButton.addEventListener('pointerup', this.handleScanPointerUp);
    this.scanButton.addEventListener('pointercancel', this.handleScanPointerUp);
    this.scanButton.addEventListener('lostpointercapture', this.handleScanPointerUp);

    this.boostButton.addEventListener('pointerdown', this.handleBoostPointerDown);
    this.boostButton.addEventListener('pointerup', this.handleBoostPointerUp);
    this.boostButton.addEventListener('pointercancel', this.handleBoostPointerUp);
    this.boostButton.addEventListener('lostpointercapture', this.handleBoostPointerUp);

    window.addEventListener('pointerdown', this.handleAnyUserGesture, { passive: true });
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private syncFocusButtonLabel(): void {
    this.focusButton.textContent =
      this.focusMode === 'ship' ? 'ФОКУС: КОРАБЛЬ' : 'ФОКУС: ДЫРА';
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
    this.rawInput.scan = this.scanButtonHeld || this.scanKeyHeld;
    this.boostButton.classList.toggle('is-active', this.rawInput.boost);
  }

  private readonly handleAnyUserGesture = (): void => {
    this.notifyGestureOnce();
  };

  private readonly handleJournalClick = (): void => {
    this.notifyGestureOnce();
    this.onJournalOpen();
  };

  private readonly handleFocusClick = (): void => {
    this.notifyGestureOnce();
    this.focusMode = this.focusMode === 'ship' ? 'blackHole' : 'ship';
    this.syncFocusButtonLabel();
    this.onFocusChange(this.focusMode);
  };

  private readonly handleJoyPointerDown = (event: PointerEvent): void => {
    this.notifyGestureOnce();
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

  private readonly handleScanPointerDown = (event: PointerEvent): void => {
    this.notifyGestureOnce();
    if (this.scanPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.scanPointerId = event.pointerId;
    try {
      this.scanButton.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    this.scanButtonHeld = true;
    this.syncRawInput();
  };

  private readonly handleScanPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.scanPointerId) {
      return;
    }
    this.scanPointerId = null;
    this.scanButtonHeld = false;
    this.syncRawInput();
  };

  private readonly handleBoostPointerDown = (event: PointerEvent): void => {
    this.notifyGestureOnce();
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
    this.notifyGestureOnce();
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
    } else if (event.code === 'KeyE') {
      this.scanKeyHeld = true;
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
    } else if (event.code === 'KeyE') {
      this.scanKeyHeld = false;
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
