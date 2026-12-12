export type SignalRisk = 'safe' | 'moderate' | 'extreme';

export interface SignalDefinition {
  readonly id: string;
  readonly name: string;
  readonly zoneLabel: string;
  readonly hint: string;
  readonly orbitRadius: number;
  readonly angleRad: number;
  readonly x: number;
  readonly z: number;
  readonly scanRadius: number;
  readonly scanTime: number;
  readonly dataReward: number;
  readonly risk: SignalRisk;
  readonly logTitle: string;
  readonly logText: string;
}

interface RawSignalSpec {
  readonly id: string;
  readonly name: string;
  readonly zoneLabel: string;
  readonly hint: string;
  readonly orbitRadius: number;
  readonly angleRad: number;
  readonly scanRadius: number;
  readonly scanTime: number;
  readonly dataReward: number;
  readonly risk: SignalRisk;
  readonly logTitle: string;
  readonly logText: string;
}

const RAW_SIGNALS: readonly RawSignalSpec[] = [
  {
    id: 'ice-beacon',
    name: 'Крио-маяк «Аврора-1»',
    zoneLabel: 'Ледяная орбита',
    hint: 'Внешняя безопасная орбита (r ≈ 60), слабая гравитация.',
    orbitRadius: 60.0,
    angleRad: 2.02,
    scanRadius: 5.5,
    scanTime: 3.5,
    dataReward: 60,
    risk: 'safe',
    logTitle: 'ЗАПИСЬ 01 // ЛЕДЯНАЯ ОРБИТА — КАЛИБРОВОЧНЫЙ МАЯК',
    logText:
      'Оптический ответчик «Аврора-1» стабильно транслирует несущую 1420 МГц. Спектральный анализ льда соседней планеты выявил следы тяжелого водорода и метановых клатратов — система захватила внешний планетезималь еще до формирования диска.',
  },
  {
    id: 'asteroid-probe',
    name: 'Обломок зонда «Гелиос-4»',
    zoneLabel: 'Пояс астероидов',
    hint: 'Каменистое кольцо на средней дистанции (r ≈ 48).',
    orbitRadius: 48.0,
    angleRad: 1.62,
    scanRadius: 5.2,
    scanTime: 3.7,
    dataReward: 80,
    risk: 'safe',
    logTitle: 'ЗАПИСЬ 02 // ПОЯС АСТЕРОИДОВ — ТЕЛЕМЕТРИЯ ЗОНДА',
    logText:
      'Восстановлен фрагмент черного ящика пропавшей миссии «Гелиос-4». Перед потерей связи гироскопы зафиксировали микроудары силикатной пыли и резкое падение тяги ионного блока — экипаж сбросил аварийный буй и ушел к внутренним орбитам.',
  },
  {
    id: 'ocean-anomaly',
    name: 'Спектральный след «Таласса»',
    zoneLabel: 'Океаническая орбита',
    hint: 'Вблизи орбиты океанической планеты (r ≈ 36).',
    orbitRadius: 36.0,
    angleRad: 1.24,
    scanRadius: 5.0,
    scanTime: 3.9,
    dataReward: 110,
    risk: 'safe',
    logTitle: 'ЗАПИСЬ 03 // ОКЕАНИЧЕСКАЯ ОРБИТА — АТМОСФЕРНАЯ АНОМАЛИЯ',
    logText:
      'Верхние слои атмосферы разогреты приливным трением и жестким УФ-излучением аккреционного диска. В облачном покрове зафиксированы устойчивые вихри водяного пара и биохимически перспективные следы свободного азота.',
  },
  {
    id: 'disk-drift',
    name: 'Кромка аккреции',
    zoneLabel: 'Внешний край диска',
    hint: 'У внешнего края светящегося диска (r ≈ 22). Ощутимый снос к центру.',
    orbitRadius: 22.0,
    angleRad: 1.88,
    scanRadius: 4.8,
    scanTime: 4.1,
    dataReward: 140,
    risk: 'moderate',
    logTitle: 'ЗАПИСЬ 04 // ВНЕШНИЙ КРАЙ ДИСКА — ГРАВИТАЦИОННЫЙ ДРЕЙФ',
    logText:
      'Поток ионизированной плазмы на кромке диска закручивает пространство в инерциальное течение. Доплеровское смещение линий железа подтверждает субрелятивистскую скорость газа; здесь уже требуется активная компенсация курса.',
  },
  {
    id: 'accel-zone',
    name: 'Релятивистский сдвиг',
    zoneLabel: 'Зона ускорения',
    hint: 'Глубоко внутри диска (r ≈ 15). Сильное притяжение — держите BOOST или прокачанный двигатель.',
    orbitRadius: 15.0,
    angleRad: 0.62,
    scanRadius: 4.6,
    scanTime: 4.3,
    dataReward: 170,
    risk: 'extreme',
    logTitle: 'ЗАПИСЬ 05 // ЗОНА УСКОРЕНИЯ — РАСХОЖДЕНИЕ ХРОНОМЕТРОВ',
    logText:
      'Бортовые атомные часы отстают от внешнего эталона на 16%. Приливные градиенты деформируют плазменные жгуты; перехваченный аварийный пакет «Гелиоса-4» указывает, что зонд провалился еще глубже к фотонной границе.',
  },
  {
    id: 'photon-limit',
    name: 'Предел фотонной сферы',
    zoneLabel: 'Предел фотонной сферы',
    hint: 'Критическая близость к горизонту (r ≈ 10.5). Экстремальное течение и замедление времени.',
    orbitRadius: 10.5,
    angleRad: 2.65,
    scanRadius: 4.5,
    scanTime: 4.5,
    dataReward: 190,
    risk: 'extreme',
    logTitle: 'ЗАПИСЬ 06 // ФОТОННАЯ ГРАНИЦА — ПОСЛЕДНИЙ ПАКЕТ «ГЕЛИОСА-4»',
    logText:
      'Свет здесь изгибается по замкнутым орбитам, а собственное время экипажа замедляется почти вдвое. Извлечен полный пакет квантовых данных: гравитационная волна от коллапса ядра стабилизировалась, открывая безопасный коридор обратного гиперпрыжка.',
  },
];

export const SIGNALS: readonly SignalDefinition[] = RAW_SIGNALS.map((spec) => ({
  ...spec,
  x: Math.cos(spec.angleRad) * spec.orbitRadius,
  z: Math.sin(spec.angleRad) * spec.orbitRadius,
}));

export const EXPEDITION_COMPLETE_TITLE = 'ЭКСПЕДИЦИЯ ЗАВЕРШЕНА — ВСЕ 6 АНОМАЛИЙ РАСШИФРОВАНЫ';
export const EXPEDITION_COMPLETE_TEXT =
  'Массив данных миссии «Гелиос-4» и гравитационные карты фотонной сферы полностью собраны. Телеметрия передана на орбитальный ретранслятор — сектор «Гаргантюа-9» признан изученным.';
