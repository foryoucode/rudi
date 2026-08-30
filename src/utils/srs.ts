import { SrsCard, CardState, AppSettings, VocabularyWord } from '../types';
import { getCookie, setCookie, deleteCookie } from './cookie';

export const SRS_STORAGE_KEY = 'vocab_srs_cards_v4';
export const SETTINGS_STORAGE_KEY = 'vocab_settings_v4';
export const STATS_COOKIE_KEY = 'vocab_anki_stats_v4';

// FSRS constant: When t = S, R = (1 + FSRS_FACTOR * 1)^(-0.5) = (1 + 19/81)^(-0.5) = 9/10 = 0.90 (90%)
const FSRS_FACTOR = 19 / 81; // ~0.2345679

/**
 * Creates initial SRS card with default FSRS state
 */
export function createInitialCard(wordId: string): SrsCard {
  return {
    id: wordId,
    wordId,
    state: 'new',
    repetitions: 0,
    intervalDays: 0,
    stability: 0,
    difficulty: 5.0,
    dueDate: new Date().toISOString(),
    lapses: 0,
    history: [],
  };
}

/**
 * Calculates current Retrievability R (0.0 to 1.0) based on elapsed time t (days) and Stability S
 * Formula: R(t, S) = (1 + (19/81) * (t / S))^(-0.5)
 */
export function calculateRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0 || elapsedDays <= 0) return 1.0;
  const r = Math.pow(1 + FSRS_FACTOR * (elapsedDays / stability), -0.5);
  return Math.max(0.0, Math.min(1.0, r));
}

/**
 * Calculates current Retrievability percentage (0 - 100%) for a given card
 */
export function getCardCurrentRetrievability(card: SrsCard): number {
  if (card.state === 'new' || !card.lastReviewed || card.stability <= 0) return 100;
  const now = new Date();
  const lastRev = new Date(card.lastReviewed);
  const elapsedDays = Math.max(0, (now.getTime() - lastRev.getTime()) / (24 * 60 * 60 * 1000));
  const r = calculateRetrievability(elapsedDays, card.stability);
  return Math.round(r * 100);
}

/**
 * Calculates raw interval from stability and desired retention (e.g. 0.90)
 * Formula: I = S * ( (r^(-2) - 1) / (19/81) )
 */
export function calculateIntervalFromStability(
  stability: number,
  desiredRetention: number = 0.90
): number {
  if (stability <= 0) return 1;
  const r = Math.max(0.70, Math.min(0.97, desiredRetention));
  if (Math.abs(r - 0.90) < 0.001) {
    return Math.max(1, Math.round(stability));
  }
  const factor = (Math.pow(r, -2) - 1) / FSRS_FACTOR;
  return Math.max(1, Math.round(stability * factor));
}

/**
 * Fuzz Factor: Adds slight random jitter to intervals to prevent review clustering
 * (Борьба с «эффектом толпы»)
 */
export function applyFuzz(interval: number, enableFuzz: boolean = true): number {
  if (!enableFuzz || interval < 3) return Math.max(1, interval);

  let jitter = 0;
  if (interval >= 3 && interval <= 6) {
    // +/- 1 day
    jitter = Math.floor(Math.random() * 3) - 1; // -1, 0, +1
  } else if (interval >= 7 && interval <= 20) {
    // +/- 1 to 2 days
    jitter = Math.floor(Math.random() * 5) - 2; // -2..+2
  } else {
    // +/- 5% to 8%
    const maxDelta = Math.max(2, Math.round(interval * 0.07));
    jitter = Math.floor(Math.random() * (maxDelta * 2 + 1)) - maxDelta;
  }

  return Math.max(1, interval + jitter);
}

/**
 * Free Spaced Repetition Scheduler (FSRS) Algorithm
 *
 * 1. 4 Grades:
 *    1 = Забыл (Again): Не вспомнил ответ. Карточка возвращается на этап обучения (< 10 мин).
 *    2 = Трудно (Hard): Вспомнил с большим усилием. Небольшой рост стабильности.
 *    3 = Хорошо (Good): Стандартный успешный ответ. Рост стабильности по плану (1д -> 3д -> 8д -> 21д -> 50д -> 4мес -> 1г).
 *    4 = Легко (Easy): Вспомнил моментально. Значительный рост стабильности и снижение сложности.
 *
 * 2. Параметры:
 *    - Сложность (Difficulty D: 1.0 .. 10.0)
 *    - Стабильность (Stability S: дни до падения R до 90%)
 *    - Извлекаемость (Retrievability R: вероятность вспомнить прямо сейчас)
 *
 * 3. Эффект тестирования:
 *    - Вспоминание на грани забывания (низкий R) даёт более сильный прирост стабильности.
 *
 * 4. Штрафы за просрочку (Overdue Penalties):
 *    - Если карточка была просрочена и забыта ("Забыл"), применяется штрафной коэффициент к стабильности.
 */
export function calculateNextReview(
  card: SrsCard,
  quality: 1 | 2 | 3 | 4,
  written: string,
  settings?: AppSettings
): SrsCard {
  const desiredRetention = settings?.desiredRetention ?? 0.90;
  const enableFuzz = settings?.enableFuzz ?? true;
  const isCorrect = quality >= 3;

  let { repetitions, lapses } = card;
  let stability = card.stability || 0;
  let difficulty = card.difficulty || 5.0;
  let state: CardState = card.state;

  const now = new Date();
  let nextDueDate = new Date(now);
  let intervalDays = 0;

  // Calculate elapsed time and overdue state
  const lastRevDate = card.lastReviewed ? new Date(card.lastReviewed) : null;
  const elapsedDays = lastRevDate
    ? Math.max(0, (now.getTime() - lastRevDate.getTime()) / (24 * 60 * 60 * 1000))
    : 0;

  // Scheduled due date check for overdue calculation
  const scheduledDueDate = card.dueDate ? new Date(card.dueDate) : now;
  const overdueDays = Math.max(
    0,
    (now.getTime() - scheduledDueDate.getTime()) / (24 * 60 * 60 * 1000)
  );
  const isOverdue = overdueDays >= 1.0;

  // Current Retrievability before this review
  const currentR =
    lastRevDate && stability > 0 ? calculateRetrievability(elapsedDays, stability) : 1.0;

  if (card.state === 'new' || card.repetitions === 0 || stability <= 0) {
    // -------------------------------------------------------------
    // ЭТАП А: НАЧАЛЬНОЕ ОБУЧЕНИЕ (Learning stage для новых карточек)
    // -------------------------------------------------------------
    if (quality === 1) {
      // Забыл (Again)
      stability = 0.4; // короткий шаг обучения ~10 минут
      difficulty = 8.0;
      repetitions = 0;
      lapses += 1;
      state = 'learning';
      intervalDays = 0;
      nextDueDate = new Date(now.getTime() + 10 * 60 * 1000); // 10 минут
    } else if (quality === 2) {
      // Трудно (Hard)
      stability = 1.2;
      difficulty = 6.5;
      repetitions = 1;
      state = 'learning';
      intervalDays = 1;
      nextDueDate = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
    } else if (quality === 3) {
      // Хорошо (Good)
      stability = 3.0;
      difficulty = 5.0;
      repetitions = 1;
      state = 'review';
      intervalDays = calculateIntervalFromStability(stability, desiredRetention);
      nextDueDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
    } else {
      // Легко (Easy)
      stability = 8.0;
      difficulty = 3.5;
      repetitions = 1;
      state = 'graduated';
      intervalDays = calculateIntervalFromStability(stability, desiredRetention);
      nextDueDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
    }
  } else {
    // -------------------------------------------------------------
    // ЭТАП Б: РАСЧЕТ ИНТЕРВАЛА ДЛЯ ИЗУЧЕННЫХ КАРТОЧЕК (Review stage)
    // -------------------------------------------------------------
    if (quality === 1) {
      // 1: ЗАБЫЛ (Again) — сброс на повторное обучение с штрафом
      lapses += 1;
      repetitions = 0;
      state = 'learning';

      // Сложность возрастает
      const diffIncrease = 1.8;
      difficulty = Math.min(10.0, Number((difficulty + diffIncrease).toFixed(2)));

      // Штраф за просрочку: если карточка была просрочена и забыта, стабильность падает сильнее
      const overduePenaltyFactor = isOverdue
        ? Math.max(0.5, 1.0 / (1.0 + Math.min(7, overdueDays) * 0.15))
        : 1.0;

      // FSRS Post-lapse stability formula
      const baseLapseStability = 0.32 * Math.pow(difficulty, -0.25) * Math.pow(Math.max(1, stability), 0.35);
      stability = Math.max(
        0.3,
        Number((baseLapseStability * overduePenaltyFactor).toFixed(2))
      );

      intervalDays = 0; // Повторить через 10 минут
      nextDueDate = new Date(now.getTime() + 10 * 60 * 1000);
    } else {
      // 2: ТРУДНО (Hard), 3: ХОРОШО (Good), 4: ЛЕГКО (Easy)
      repetitions += 1;

      // 1. Обновление сложности с возвратом к среднему (Mean Reversion к 5.0)
      const gradeDelta = -(quality - 3) * 0.75;
      const meanReversion = 0.08 * (5.0 - difficulty);
      difficulty = Math.max(
        1.0,
        Math.min(10.0, Number((difficulty + gradeDelta + meanReversion).toFixed(2)))
      );

      // 2. Эффект тестирования (Testing effect): Вспоминание при низком R даёт больший буст
      const retrievabilityBoost = Math.exp(0.85 * (1.0 - currentR));
      const difficultyFactor = 11.0 - difficulty;

      // Бонус оценки: Трудно = 0.65, Хорошо = 1.0, Легко = 1.4
      const gradeBonus = quality === 2 ? 0.65 : quality === 3 ? 1.0 : 1.4;

      // FSRS Уравнение роста стабильности
      const stabilityMultiplier =
        1.0 +
        (difficultyFactor * 0.18) *
          Math.pow(Math.max(1, stability), -0.38) *
          (retrievabilityBoost - 0.1) *
          gradeBonus;

      stability = Math.max(1.0, Number((stability * stabilityMultiplier).toFixed(2)));

      if (quality === 4) {
        // Дополнительный буст для мгновенного "Легко"
        stability = Number((stability * 1.25).toFixed(2));
      }

      // Переход в статус изученной (Graduated)
      if (stability >= 10 || repetitions >= 3) {
        state = 'graduated';
      } else {
        state = 'review';
      }

      // 3. Вычисление интервала по целевой удерживаемости (90%) + Fuzz Factor
      const rawInterval = calculateIntervalFromStability(stability, desiredRetention);
      intervalDays = applyFuzz(rawInterval, enableFuzz);
      nextDueDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
    }
  }

  const updatedHistory = [
    ...(card.history || []),
    {
      date: now.toISOString(),
      quality,
      written,
      isCorrect,
      stability,
      difficulty,
      retrievability: Number(currentR.toFixed(3)),
      intervalDays,
      overdueDays: isOverdue ? Number(overdueDays.toFixed(1)) : 0,
    },
  ];

  return {
    ...card,
    state,
    repetitions,
    intervalDays,
    stability,
    difficulty,
    dueDate: nextDueDate.toISOString(),
    lapses,
    lastReviewed: now.toISOString(),
    isOverdue: false,
    overdueDays: 0,
    history: updatedHistory,
  };
}

/**
 * Formats day interval into concise Russian duration string
 */
export function formatIntervalPreviewText(days: number): string {
  if (days <= 0) return '< 10 мин';
  if (days === 1) return '1 дн';
  if (days < 30) return `${days} дн`;
  if (days < 365) {
    const months = Math.round(days / 30);
    return `${months} мес`;
  }
  const years = (days / 365).toFixed(1);
  return `${years.endsWith('.0') ? years.slice(0, -2) : years} г`;
}

/**
 * Calculates interval preview text for FSRS 4 response buttons
 */
export function getIntervalPreview(
  card: SrsCard,
  quality: 1 | 2 | 3 | 4,
  settings?: AppSettings
): string {
  if (quality === 1) return '< 10 мин';

  const desiredRetention = settings?.desiredRetention ?? 0.90;

  if (card.state === 'new' || card.repetitions === 0 || !card.stability) {
    if (quality === 2) return '1 дн';
    if (quality === 3) return `${calculateIntervalFromStability(3.0, desiredRetention)} дн`;
    return `${calculateIntervalFromStability(8.0, desiredRetention)} дн`;
  }

  // Simulate next review
  const simulated = calculateNextReview(card, quality, '', {
    ...settings,
    desiredRetention,
    enableFuzz: false,
  } as AppSettings);

  return formatIntervalPreviewText(simulated.intervalDays);
}

/**
 * Loads SRS cards from localStorage or backup Cookies
 */
export function loadSrsCards(): Record<string, SrsCard> {
  try {
    const rawLocal = localStorage.getItem(SRS_STORAGE_KEY);
    if (rawLocal) {
      return JSON.parse(rawLocal);
    }
  } catch (e) {
    console.warn('Failed to load SRS cards from localStorage', e);
  }

  try {
    const rawCookie = getCookie(SRS_STORAGE_KEY);
    if (rawCookie) {
      return JSON.parse(rawCookie);
    }
  } catch (e) {
    console.warn('Failed to load SRS cards from cookies', e);
  }

  return {};
}

/**
 * Saves SRS cards to both localStorage and Cookie storage
 */
export function saveSrsCards(cards: Record<string, SrsCard>): void {
  const jsonStr = JSON.stringify(cards);

  try {
    localStorage.setItem(SRS_STORAGE_KEY, jsonStr);
  } catch (e) {
    console.warn('Failed to save to localStorage', e);
  }

  try {
    setCookie(SRS_STORAGE_KEY, jsonStr, 365);

    const learnedCount = Object.values(cards).filter(
      (c) => c.state === 'graduated' || (c.state === 'review' && c.stability >= 10)
    ).length;
    const statsSummary = JSON.stringify({
      totalCards: Object.keys(cards).length,
      learned: learnedCount,
      updatedAt: new Date().toISOString(),
    });
    setCookie(STATS_COOKIE_KEY, statsSummary, 365);
  } catch (e) {
    console.warn('Failed to save to cookies', e);
  }
}

/**
 * Load & save settings to Cookie and localStorage
 */
export function loadSettings(defaultSettings: AppSettings): AppSettings {
  try {
    const rawLocal = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (rawLocal) {
      return { ...defaultSettings, ...JSON.parse(rawLocal) };
    }
  } catch (e) {
    console.warn('Failed to load settings from localStorage', e);
  }

  try {
    const rawCookie = getCookie(SETTINGS_STORAGE_KEY);
    if (rawCookie) {
      return { ...defaultSettings, ...JSON.parse(rawCookie) };
    }
  } catch (e) {
    console.warn('Failed to load settings from cookies', e);
  }

  return defaultSettings;
}

export function saveSettings(settings: AppSettings): void {
  const jsonStr = JSON.stringify(settings);
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, jsonStr);
  } catch (e) {
    console.warn('Failed to save settings to localStorage', e);
  }
  try {
    setCookie(SETTINGS_STORAGE_KEY, jsonStr, 365);
  } catch (e) {
    console.warn('Failed to save settings to cookies', e);
  }
}

export function resetSrsStorage(): void {
  try {
    localStorage.removeItem(SRS_STORAGE_KEY);
  } catch (e) {}
  try {
    deleteCookie(SRS_STORAGE_KEY);
    deleteCookie(STATS_COOKIE_KEY);
  } catch (e) {}
}

/**
 * Fisher-Yates array shuffle for true random distribution
 */
export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Calculate accurate FSRS daily queue with overdue rollover
 */
export interface AnkiDeckStats {
  totalWords: number;
  newWordsTotal: number;
  newDueToday: number;
  reviewsDueToday: number;
  overdueCount: number;
  totalDueToday: number;
  learnedCount: number;
  averageStability: number;
  averageDifficulty: number;
  dueReviewWordIds: string[];
  overdueWordIds: string[];
  newWordIdsToday: string[];
  sessionQueue: string[];
}

export function getAnkiDeckStats(
  words: VocabularyWord[],
  cards: Record<string, SrsCard>,
  settings: AppSettings
): AnkiDeckStats {
  const now = new Date();
  const todayDateStr = now.toISOString().slice(0, 10); // "YYYY-MM-DD"

  const dueReviewWordIds: string[] = [];
  const overdueWordIds: string[] = [];
  const allNewWordIds: string[] = [];
  const futureReviewWordIds: string[] = [];

  let learnedCount = 0;
  let newIntroducedTodayCount = 0;
  let totalStability = 0;
  let totalDifficulty = 0;
  let activeCardsCount = 0;

  for (const word of words) {
    const card = cards[word.id];
    if (!card || card.state === 'new' || !card.history || card.history.length === 0) {
      allNewWordIds.push(word.id);
    } else {
      activeCardsCount += 1;
      totalStability += card.stability || 0;
      totalDifficulty += card.difficulty || 5.0;

      // Check if first studied today
      const firstStudyDate = card.history[0]?.date?.slice(0, 10);
      if (firstStudyDate === todayDateStr) {
        newIntroducedTodayCount += 1;
      }

      const dueDate = new Date(card.dueDate);
      if (dueDate <= now) {
        // Due today or overdue from previous days (Штраф/перенос)
        dueReviewWordIds.push(word.id);
        const dayDiff = (now.getTime() - dueDate.getTime()) / (24 * 60 * 60 * 1000);
        if (dayDiff >= 1.0) {
          overdueWordIds.push(word.id);
        }
      } else {
        futureReviewWordIds.push(word.id);
      }

      if (card.state === 'graduated' || (card.stability >= 10 && card.repetitions >= 2)) {
        learnedCount += 1;
      }
    }
  }

  // FSRS new cards limit for today
  const maxNewSetting = settings.newCardsPerDay ?? 30;
  const remainingNewSlotsToday = Math.max(0, maxNewSetting - newIntroducedTodayCount);
  const newDueToday = Math.min(allNewWordIds.length, remainingNewSlotsToday);

  // FSRS reviews due today: All cards due or overdue as determined by memory decay algorithm (No artificial limit)
  const reviewsDueToday = dueReviewWordIds.length;

  // Randomize candidate new cards
  const shuffledNewCandidates = shuffleArray(allNewWordIds);
  const newWordIdsToday = shuffledNewCandidates.slice(0, newDueToday);

  // Prioritize overdue cards (перенесённые со вчера)
  const shuffledOverdue = shuffleArray(overdueWordIds);
  const regularDue = dueReviewWordIds.filter((id) => !overdueWordIds.includes(id));
  const shuffledRegular = shuffleArray(regularDue);
  const selectedReviews = [...shuffledOverdue, ...shuffledRegular];

  let sessionQueue: string[] = [];
  if (selectedReviews.length > 0 || newWordIdsToday.length > 0) {
    // Interleave overdue and reviews first, with new words
    sessionQueue = shuffleArray([...selectedReviews, ...newWordIdsToday]);
  } else if (words.length > 0) {
    // If all reviews for today are finished, allow reviewing upcoming cards randomly
    sessionQueue = shuffleArray(futureReviewWordIds).slice(0, maxNewSetting);
  }

  const totalDueToday = selectedReviews.length + newWordIdsToday.length;

  return {
    totalWords: words.length,
    newWordsTotal: allNewWordIds.length,
    newDueToday,
    reviewsDueToday: selectedReviews.length,
    overdueCount: overdueWordIds.length,
    totalDueToday,
    learnedCount,
    averageStability:
      activeCardsCount > 0 ? Number((totalStability / activeCardsCount).toFixed(1)) : 0,
    averageDifficulty:
      activeCardsCount > 0 ? Number((totalDifficulty / activeCardsCount).toFixed(1)) : 5.0,
    dueReviewWordIds: selectedReviews,
    overdueWordIds,
    newWordIdsToday,
    sessionQueue,
  };
}
