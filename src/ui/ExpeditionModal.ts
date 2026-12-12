import type { SoundSynth } from '../audio/SoundSynth';
import {
  EXPEDITION_COMPLETE_TEXT,
  EXPEDITION_COMPLETE_TITLE,
  SIGNALS,
} from '../data/signals';
import {
  UPGRADE_DEFINITIONS,
  type ProgressStore,
  type UpgradeId,
} from '../game/ProgressStore';

type ModalTab = 'journal' | 'upgrades';

export interface ExpeditionModalOptions {
  container: HTMLElement;
  progressStore: ProgressStore;
  soundSynth: SoundSynth;
  onOpenChange: (isOpen: boolean) => void;
  onProgressReset?: () => void;
}

export class ExpeditionModal {
  private readonly progressStore: ProgressStore;
  private readonly soundSynth: SoundSynth;
  private readonly onOpenChange: (isOpen: boolean) => void;
  private readonly onProgressReset?: () => void;

  private readonly dialog: HTMLDialogElement;
  private readonly dataBadge: HTMLSpanElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly journalTabBtn: HTMLButtonElement;
  private readonly upgradesTabBtn: HTMLButtonElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly resetButton: HTMLButtonElement;

  private activeTab: ModalTab = 'journal';
  private resetArmed = false;
  private resetTimerId: number | null = null;
  private pressedOutside = false;
  private readonly usesClosedByFallback: boolean;
  private readonly unsubscribeStore: () => void;
  private isDisposed = false;

  constructor(options: ExpeditionModalOptions) {
    this.progressStore = options.progressStore;
    this.soundSynth = options.soundSynth;
    this.onOpenChange = options.onOpenChange;
    this.onProgressReset = options.onProgressReset;

    this.dialog = document.createElement('dialog');
    this.dialog.className = 'exp-modal';
    this.dialog.setAttribute('aria-labelledby', 'exp-modal-title');
    this.dialog.setAttribute('closedby', 'any');
    this.usesClosedByFallback = !('closedBy' in HTMLDialogElement.prototype);

    // Header
    const header = document.createElement('header');
    header.className = 'exp-modal__header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'exp-modal__title-wrap';

    const title = document.createElement('h1');
    title.id = 'exp-modal-title';
    title.className = 'exp-modal__title';
    title.textContent = 'БОРТОВОЙ ЖУРНАЛ';

    this.dataBadge = document.createElement('span');
    this.dataBadge.className = 'exp-modal__data';
    this.dataBadge.textContent = '0 DATA';

    titleWrap.append(title, this.dataBadge);

    this.closeButton = document.createElement('button');
    this.closeButton.type = 'button';
    this.closeButton.className = 'exp-modal__close';
    this.closeButton.setAttribute('aria-label', 'Закрыть бортовой журнал');
    this.closeButton.textContent = '✕';

    header.append(titleWrap, this.closeButton);

    // Tab switcher
    const tabBar = document.createElement('div');
    tabBar.className = 'exp-modal__tabs';
    tabBar.setAttribute('role', 'tablist');

    this.journalTabBtn = document.createElement('button');
    this.journalTabBtn.type = 'button';
    this.journalTabBtn.className = 'exp-modal__tab is-active';
    this.journalTabBtn.setAttribute('role', 'tab');
    this.journalTabBtn.setAttribute('aria-selected', 'true');
    this.journalTabBtn.autofocus = true;

    this.upgradesTabBtn = document.createElement('button');
    this.upgradesTabBtn.type = 'button';
    this.upgradesTabBtn.className = 'exp-modal__tab';
    this.upgradesTabBtn.setAttribute('role', 'tab');
    this.upgradesTabBtn.setAttribute('aria-selected', 'false');
    this.upgradesTabBtn.textContent = 'АПГРЕЙДЫ';

    tabBar.append(this.journalTabBtn, this.upgradesTabBtn);

    // Scrollable body
    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'exp-modal__body';
    this.bodyEl.setAttribute('role', 'tabpanel');

    // Footer
    const footer = document.createElement('footer');
    footer.className = 'exp-modal__footer';

    this.resetButton = document.createElement('button');
    this.resetButton.type = 'button';
    this.resetButton.className = 'exp-modal__reset';
    this.resetButton.textContent = 'Сбросить прогресс';

    footer.appendChild(this.resetButton);

    this.dialog.append(header, tabBar, this.bodyEl, footer);
    options.container.appendChild(this.dialog);

    this.bindEvents();
    this.unsubscribeStore = this.progressStore.subscribe(() => {
      this.render();
    });
    this.render();
  }

  public open(tab?: ModalTab): void {
    if (this.isDisposed) {
      return;
    }
    if (tab) {
      this.activeTab = tab;
    }
    this.disarmReset();
    this.render();
    if (!this.dialog.open) {
      this.dialog.showModal();
      this.onOpenChange(true);
    }
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;
    this.disarmReset();
    this.unsubscribeStore();

    this.closeButton.removeEventListener('click', this.handleCloseClick);
    this.journalTabBtn.removeEventListener('click', this.handleJournalTab);
    this.upgradesTabBtn.removeEventListener('click', this.handleUpgradesTab);
    this.resetButton.removeEventListener('click', this.handleResetClick);
    this.dialog.removeEventListener('close', this.handleDialogClose);

    if (this.usesClosedByFallback) {
      this.dialog.removeEventListener('pointerdown', this.handleBackdropPointerDown);
      this.dialog.removeEventListener('pointerup', this.handleBackdropPointerUp);
    }

    if (this.dialog.open) {
      this.dialog.close();
    }
    this.dialog.remove();
  }

  private bindEvents(): void {
    this.closeButton.addEventListener('click', this.handleCloseClick);
    this.journalTabBtn.addEventListener('click', this.handleJournalTab);
    this.upgradesTabBtn.addEventListener('click', this.handleUpgradesTab);
    this.resetButton.addEventListener('click', this.handleResetClick);
    this.dialog.addEventListener('close', this.handleDialogClose);

    if (this.usesClosedByFallback) {
      this.dialog.addEventListener('pointerdown', this.handleBackdropPointerDown);
      this.dialog.addEventListener('pointerup', this.handleBackdropPointerUp);
    }
  }

  private render(): void {
    const scanned = this.progressStore.getScannedCount();
    const total = this.progressStore.getTotalSignals();
    const dataPoints = this.progressStore.getDataPoints();

    this.dataBadge.textContent = `${dataPoints} DATA`;
    this.journalTabBtn.textContent = `ЖУРНАЛ (${scanned}/${total})`;

    const isJournal = this.activeTab === 'journal';
    this.journalTabBtn.classList.toggle('is-active', isJournal);
    this.journalTabBtn.setAttribute('aria-selected', String(isJournal));
    this.upgradesTabBtn.classList.toggle('is-active', !isJournal);
    this.upgradesTabBtn.setAttribute('aria-selected', String(!isJournal));

    // Preserve active upgrade button focus across re-renders
    const focusedUpgradeId =
      document.activeElement instanceof HTMLButtonElement
        ? document.activeElement.dataset.upgradeId
        : undefined;

    this.bodyEl.replaceChildren();
    if (isJournal) {
      this.renderJournalTab(scanned, total);
    } else {
      this.renderUpgradesTab(dataPoints, focusedUpgradeId);
    }
  }

  private renderJournalTab(scanned: number, total: number): void {
    if (scanned >= total) {
      const completeCard = document.createElement('section');
      completeCard.className = 'exp-card exp-card--complete';

      const heading = document.createElement('h2');
      heading.className = 'exp-card__title';
      heading.textContent = EXPEDITION_COMPLETE_TITLE;

      const text = document.createElement('p');
      text.className = 'exp-card__text';
      text.textContent = EXPEDITION_COMPLETE_TEXT;

      completeCard.append(heading, text);
      this.bodyEl.appendChild(completeCard);
    }

    for (let i = 0; i < SIGNALS.length; i += 1) {
      const sig = SIGNALS[i];
      const unlocked = this.progressStore.isScanned(sig.id);

      const card = document.createElement('article');
      card.className = unlocked ? 'exp-card is-unlocked' : 'exp-card is-locked';

      const topRow = document.createElement('div');
      topRow.className = 'exp-card__top';

      const heading = document.createElement('h2');
      heading.className = 'exp-card__title';
      heading.textContent = unlocked ? sig.logTitle : `${sig.name} — ${sig.zoneLabel}`;

      const badge = document.createElement('span');
      badge.className = unlocked
        ? 'exp-card__badge is-unlocked'
        : `exp-card__badge is-${sig.risk}`;
      badge.textContent = unlocked
        ? `ИЗУЧЕНО · +${sig.dataReward} DATA`
        : `+${sig.dataReward} DATA`;

      topRow.append(heading, badge);

      const body = document.createElement('p');
      body.className = 'exp-card__text';
      body.textContent = unlocked ? sig.logText : sig.hint;

      card.append(topRow, body);
      this.bodyEl.appendChild(card);
    }
  }

  private renderUpgradesTab(
    dataPoints: number,
    focusedUpgradeId?: string
  ): void {
    for (let i = 0; i < UPGRADE_DEFINITIONS.length; i += 1) {
      const def = UPGRADE_DEFINITIONS[i];
      const level = this.progressStore.getUpgradeLevel(def.id);
      const nextCost = this.progressStore.getNextUpgradeCost(def.id);
      const totalBonus = level * def.bonusPerLevelPercent;

      const card = document.createElement('article');
      card.className = 'exp-card exp-card--upgrade';

      const topRow = document.createElement('div');
      topRow.className = 'exp-card__top';

      const heading = document.createElement('h2');
      heading.className = 'exp-card__title';
      heading.textContent = def.name;

      const bonusBadge = document.createElement('span');
      bonusBadge.className =
        level > 0 ? 'exp-card__badge is-unlocked' : 'exp-card__badge';
      bonusBadge.textContent = totalBonus > 0 ? `+${totalBonus}%` : 'БАЗА';

      topRow.append(heading, bonusBadge);

      const desc = document.createElement('p');
      desc.className = 'exp-card__text';
      desc.textContent = def.description;

      const bottomRow = document.createElement('div');
      bottomRow.className = 'exp-upgrade__bottom';

      const levelDots = document.createElement('div');
      levelDots.className = 'exp-upgrade__levels';
      levelDots.setAttribute('aria-label', `Уровень ${level} из ${def.maxLevel}`);
      for (let step = 0; step < def.maxLevel; step += 1) {
        const bar = document.createElement('span');
        bar.className =
          step < level ? 'exp-upgrade__bar is-filled' : 'exp-upgrade__bar';
        levelDots.appendChild(bar);
      }

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'exp-upgrade__buy';
      buyBtn.dataset.upgradeId = def.id;

      if (nextCost === null) {
        buyBtn.textContent = 'МАКС.';
        buyBtn.disabled = true;
      } else {
        buyBtn.textContent = `УЛУЧШИТЬ · ${nextCost} DATA`;
        buyBtn.disabled = dataPoints < nextCost;
      }

      buyBtn.addEventListener('click', () => {
        this.handlePurchase(def.id);
      });

      bottomRow.append(levelDots, buyBtn);
      card.append(topRow, desc, bottomRow);
      this.bodyEl.appendChild(card);

      if (focusedUpgradeId === def.id) {
        buyBtn.focus();
      }
    }
  }

  private handlePurchase(id: UpgradeId): void {
    this.soundSynth.unlock();
    if (this.progressStore.purchaseUpgrade(id)) {
      this.soundSynth.playUpgrade();
    }
  }

  private disarmReset(): void {
    this.resetArmed = false;
    if (this.resetTimerId !== null) {
      window.clearTimeout(this.resetTimerId);
      this.resetTimerId = null;
    }
    this.resetButton.textContent = 'Сбросить прогресс';
    this.resetButton.classList.remove('is-armed');
  }

  private isOutsideDialog(event: PointerEvent): boolean {
    const r = this.dialog.getBoundingClientRect();
    return (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    );
  }

  private readonly handleCloseClick = (): void => {
    this.close();
  };

  private readonly handleJournalTab = (): void => {
    this.activeTab = 'journal';
    this.render();
  };

  private readonly handleUpgradesTab = (): void => {
    this.activeTab = 'upgrades';
    this.render();
  };

  private readonly handleResetClick = (): void => {
    this.soundSynth.unlock();
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.resetButton.textContent = 'Подтвердить сброс?';
      this.resetButton.classList.add('is-armed');
      this.resetTimerId = window.setTimeout(() => {
        this.disarmReset();
      }, 3500);
      return;
    }

    this.disarmReset();
    this.progressStore.resetProgress();
    this.onProgressReset?.();
  };

  private readonly handleDialogClose = (): void => {
    this.disarmReset();
    this.onOpenChange(false);
  };

  private readonly handleBackdropPointerDown = (event: PointerEvent): void => {
    this.pressedOutside = this.isOutsideDialog(event);
  };

  private readonly handleBackdropPointerUp = (event: PointerEvent): void => {
    if (this.pressedOutside && this.isOutsideDialog(event)) {
      this.close();
    }
    this.pressedOutside = false;
  };
}
