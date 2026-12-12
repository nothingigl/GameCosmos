import { SIGNALS } from '../data/signals';

const STORAGE_KEY = 'gamecosmos_progress_v1';

export type UpgradeId = 'engine' | 'boost' | 'scanner';

export interface UpgradeLevels {
  engine: number;
  boost: number;
  scanner: number;
}

export interface UpgradeMultipliers {
  engine: number;
  boost: number;
  scanner: number;
}

export interface UpgradeDefinition {
  readonly id: UpgradeId;
  readonly name: string;
  readonly description: string;
  readonly bonusPerLevelPercent: number;
  readonly maxLevel: number;
  readonly costs: readonly [number, number, number];
}

export const UPGRADE_DEFINITIONS: readonly UpgradeDefinition[] = [
  {
    id: 'engine',
    name: 'Тяга двигателя',
    description: '+20% к базовой скорости и ускорению за уровень (помогает против гравитации)',
    bonusPerLevelPercent: 20,
    maxLevel: 3,
    costs: [50, 85, 130],
  },
  {
    id: 'boost',
    name: 'Мощность BOOST',
    description: '+25% к ускорению форсажа за уровень',
    bonusPerLevelPercent: 25,
    maxLevel: 3,
    costs: [45, 75, 115],
  },
  {
    id: 'scanner',
    name: 'Сканер',
    description: '+25% к радиусу зоны и скорости сканирования за уровень',
    bonusPerLevelPercent: 25,
    maxLevel: 3,
    costs: [40, 65, 85],
  },
];

interface PersistedProgress {
  dataPoints: number;
  scannedIds: string[];
  upgrades: UpgradeLevels;
}

type ProgressListener = () => void;

const VALID_SIGNAL_IDS = new Set(SIGNALS.map((s) => s.id));

function clampLevel(val: unknown, maxLevel: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return 0;
  }
  const intVal = Math.floor(val);
  return intVal < 0 ? 0 : intVal > maxLevel ? maxLevel : intVal;
}

export class ProgressStore {
  public readonly multipliers: UpgradeMultipliers = {
    engine: 1,
    boost: 1,
    scanner: 1,
  };

  private dataPoints = 0;
  private scannedSet = new Set<string>();
  private upgrades: UpgradeLevels = {
    engine: 0,
    boost: 0,
    scanner: 0,
  };
  private readonly listeners = new Set<ProgressListener>();

  constructor() {
    this.load();
    this.syncMultipliers();
  }

  public isScanned(signalId: string): boolean {
    return this.scannedSet.has(signalId);
  }

  public getScannedCount(): number {
    return this.scannedSet.size;
  }

  public getTotalSignals(): number {
    return SIGNALS.length;
  }

  public getDataPoints(): number {
    return this.dataPoints;
  }

  public getUpgradeLevel(id: UpgradeId): number {
    return this.upgrades[id];
  }

  public getNextUpgradeCost(id: UpgradeId): number | null {
    const def = UPGRADE_DEFINITIONS.find((u) => u.id === id);
    if (!def) {
      return null;
    }
    const lvl = this.upgrades[id];
    if (lvl >= def.maxLevel) {
      return null;
    }
    return def.costs[lvl];
  }

  public markScanned(signalId: string, dataReward: number): boolean {
    if (!VALID_SIGNAL_IDS.has(signalId) || this.scannedSet.has(signalId)) {
      return false;
    }
    this.scannedSet.add(signalId);
    this.dataPoints += Math.max(0, Math.round(dataReward));
    this.save();
    this.notify();
    return true;
  }

  public purchaseUpgrade(id: UpgradeId): boolean {
    const cost = this.getNextUpgradeCost(id);
    if (cost === null || this.dataPoints < cost) {
      return false;
    }
    this.dataPoints -= cost;
    this.upgrades[id] += 1;
    this.syncMultipliers();
    this.save();
    this.notify();
    return true;
  }

  public resetProgress(): void {
    this.dataPoints = 0;
    this.scannedSet.clear();
    this.upgrades.engine = 0;
    this.upgrades.boost = 0;
    this.upgrades.scanner = 0;
    this.syncMultipliers();
    this.save();
    this.notify();
  }

  public subscribe(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private syncMultipliers(): void {
    this.multipliers.engine = 1 + 0.2 * this.upgrades.engine;
    this.multipliers.boost = 1 + 0.25 * this.upgrades.boost;
    this.multipliers.scanner = 1 + 0.25 * this.upgrades.scanner;
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return;
      }
      const record = parsed as Record<string, unknown>;

      if (typeof record.dataPoints === 'number' && Number.isFinite(record.dataPoints)) {
        this.dataPoints = Math.max(0, Math.round(record.dataPoints));
      }

      if (Array.isArray(record.scannedIds)) {
        for (const id of record.scannedIds) {
          if (typeof id === 'string' && VALID_SIGNAL_IDS.has(id)) {
            this.scannedSet.add(id);
          }
        }
      }

      if (record.upgrades && typeof record.upgrades === 'object') {
        const upg = record.upgrades as Record<string, unknown>;
        this.upgrades.engine = clampLevel(upg.engine, 3);
        this.upgrades.boost = clampLevel(upg.boost, 3);
        this.upgrades.scanner = clampLevel(upg.scanner, 3);
      }
    } catch {
      // Ignore storage access errors or malformed JSON
    }
  }

  private save(): void {
    try {
      const payload: PersistedProgress = {
        dataPoints: this.dataPoints,
        scannedIds: Array.from(this.scannedSet),
        upgrades: { ...this.upgrades },
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota/private mode storage errors
    }
  }
}
