export interface VocabularyWord {
  id: string;
  word: string; // The correct Russian word (lowercase)
  stressedLetter?: string; // e.g. "о" in молокó or index
  stressIndex?: number; // 0-based index of stressed vowel
  difficultLetters?: string; // key orthograms e.g. "и, е" in винегрет
  definition?: string; // brief meaning
  example?: string; // example sentence with "___" placeholder
  grade?: string; // 'grade_1_4' | 'grade_5_7' | 'grade_8_9' | 'grade_10_11' | 'frequent_mistakes' | 'custom'
  deckId: string;
  isCustom?: boolean;
}

export type CardState = 'new' | 'learning' | 'review' | 'graduated';

export interface SrsCard {
  id: string; // matches wordId
  wordId: string;
  state: CardState;
  repetitions: number; // consecutive correct answers
  intervalDays: number; // days until next review (or 0 for learning)
  stability: number; // FSRS: Memory stability in days (time for R to reach 90% retention)
  difficulty: number; // FSRS: Difficulty score from 1.0 (easiest) to 10.0 (hardest)
  easeFactor?: number; // legacy SM-2 compatibility
  dueDate: string; // ISO string
  lapses: number; // number of times failed ("Забыл")
  lastReviewed?: string;
  isOverdue?: boolean;
  overdueDays?: number;
  schedulerVersion?: number;
  fsrsState?: number;
  learningSteps?: number;
  history: Array<{
    date: string;
    quality: 1 | 2 | 3 | 4; // 1: Again (Забыл), 2: Hard (Трудно), 3: Good (Хорошо), 4: Easy (Легко)
    written: string;
    isCorrect: boolean;
    stability?: number;
    difficulty?: number;
    retrievability?: number;
    intervalDays?: number;
    overdueDays?: number;
    mode?: 'daily' | 'extra' | 'dictation';
    cycle?: string;
  }>;
}

export interface Deck {
  id: string;
  title: string;
  description: string;
  badge: string;
  color: string;
  iconName: string;
  isCustom?: boolean;
}

export interface AppSettings {
  autoPlayAudio: boolean;
  speechRate: number; // 0.7 to 1.3
  selectedWebVoice: string;
  showPlaceholderLength: boolean;
  showDefinitionHint: boolean;
  soundEffects: boolean;
  dailyGoal: number; // Total cards per session
  newCardsPerDay: number; // New cards introduced per day (10, 20, 30, 50)
  desiredRetention: number; // FSRS target retention rate: 0.80 - 0.97 (default 0.90)
  enableFuzz: boolean; // FSRS Fuzz Factor: anti-clustering jitter
  srsMode: 'fsrs' | 'drill'; // Default modern FSRS or drill mode
  theme: 'paper' | 'dark' | 'clean';
}

export interface CharDiffItem {
  char: string;
  expectedChar?: string;
  status: 'correct' | 'wrong' | 'missing' | 'extra';
}

export interface CheckResult {
  isCorrect: boolean;
  expectedWord: string;
  recognizedWord: string;
  charDiff: CharDiffItem[];
  confidence?: number;
  notes?: string;
}
