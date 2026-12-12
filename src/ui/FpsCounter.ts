export class FpsCounter {
  private readonly root: HTMLDivElement;
  private readonly fpsSpan: HTMLSpanElement;
  private readonly frameTimeSpan: HTMLSpanElement;

  private lastSampleTime = 0;
  private frameCount = 0;
  private stateClass: 'fps-good' | 'fps-warn' | 'fps-low' = 'fps-good';

  constructor(container: HTMLElement = document.body) {
    this.root = document.createElement('div');
    this.root.className = 'fps-counter fps-good';
    this.root.setAttribute('aria-live', 'off');

    this.fpsSpan = document.createElement('span');
    this.fpsSpan.className = 'fps-counter__value';
    this.fpsSpan.textContent = '-- FPS';

    this.frameTimeSpan = document.createElement('span');
    this.frameTimeSpan.className = 'fps-counter__frame-time';
    this.frameTimeSpan.textContent = '--.- ms';

    this.root.append(this.fpsSpan, this.frameTimeSpan);
    container.appendChild(this.root);
  }

  public tick(nowMs: number): void {
    if (this.lastSampleTime === 0) {
      this.lastSampleTime = nowMs;
      this.frameCount = 0;
      return;
    }

    this.frameCount += 1;
    const elapsedMs = nowMs - this.lastSampleTime;
    if (elapsedMs < 250) {
      return;
    }

    const fps = Math.round((this.frameCount * 1000) / elapsedMs);
    const avgFrameMs = elapsedMs / this.frameCount;

    this.fpsSpan.textContent = `${fps} FPS`;
    this.frameTimeSpan.textContent = `${avgFrameMs.toFixed(1)} ms`;

    const nextClass =
      fps >= 50 ? 'fps-good' : fps >= 30 ? 'fps-warn' : 'fps-low';
    if (nextClass !== this.stateClass) {
      this.root.classList.remove(this.stateClass);
      this.root.classList.add(nextClass);
      this.stateClass = nextClass;
    }

    this.lastSampleTime = nowMs;
    this.frameCount = 0;
  }

  public reset(): void {
    this.lastSampleTime = 0;
    this.frameCount = 0;
  }

  public dispose(): void {
    this.root.remove();
  }
}
