import React, { useState, useMemo } from 'react';
import {
  Settings,
  BarChart3,
  ArrowLeft,
  RotateCcw,
  Trophy,
  Keyboard,
  Moon,
  Sun,
} from 'lucide-react';
import { VocabularyWord, SrsCard, AppSettings } from './types';
import { DEFAULT_DECKS, DEFAULT_WORDS } from './data/defaultWords';
import {
  loadSrsCards,
  saveSrsCards,
  createInitialCard,
  calculateNextReview,
  loadSettings,
  saveSettings,
  resetSrsStorage,
  getAnkiDeckStats,
  shuffleArray,
} from './utils/srs';
import { DeckSelector } from './components/DeckSelector';
import { ReviewCard } from './components/ReviewCard';
import { SettingsModal } from './components/SettingsModal';
import { StatsModal } from './components/StatsModal';
import { playSoundEffect } from './utils/audio';

const DEFAULT_SETTINGS: AppSettings = {
  autoPlayAudio: true,
  speechRate: 0.9,
  selectedWebVoice: '',
  showPlaceholderLength: true,
  showDefinitionHint: true,
  soundEffects: true,
  dailyGoal: 30,
  newCardsPerDay: 30,
  desiredRetention: 0.90,
  enableFuzz: true,
  srsMode: 'fsrs',
  theme: 'paper',
};

export default function App() {
  const [words] = useState<VocabularyWord[]>(DEFAULT_WORDS);

  // State: SRS Cards (synced to Cookies + LocalStorage)
  const [cards, setCards] = useState<Record<string, SrsCard>>(() => {
    return loadSrsCards();
  });

  // State: Settings (synced to Cookies + LocalStorage)
  const [settings, setSettings] = useState<AppSettings>(() => {
    return loadSettings(DEFAULT_SETTINGS);
  });

  const isDark = (settings.theme ?? 'paper') === 'dark';

  // Navigation & Session
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [sessionQueue, setSessionQueue] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [sessionCorrectCount, setSessionCorrectCount] = useState(0);
  const [sessionTotalReviewed, setSessionTotalReviewed] = useState(0);

  // Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);

  // Decks list
  const allDecks = DEFAULT_DECKS;

  // Persist settings (Cookies + LocalStorage)
  const handleUpdateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    saveSettings(newSettings);
  };

  // Quick toggle dark mode
  const handleToggleTheme = () => {
    playSoundEffect('click');
    const newTheme = isDark ? 'paper' : 'dark';
    handleUpdateSettings({ ...settings, theme: newTheme });
  };

  // Reload state after full file import
  const handleImportSuccess = () => {
    const freshCards = loadSrsCards();
    const freshSettings = loadSettings(DEFAULT_SETTINGS);
    setCards(freshCards);
    setSettings(freshSettings);
    setIsSettingsOpen(false);
  };

  // Persist cards (Cookies + LocalStorage)
  const updateCard = (updatedCard: SrsCard) => {
    setCards((prev) => {
      const next = { ...prev, [updatedCard.id]: updatedCard };
      saveSrsCards(next);
      return next;
    });
  };

  // Start study session for deck (Automatic FSRS Queue calculation)
  const handleSelectDeck = (deckId: string) => {
    setActiveDeckId(deckId);
    setSessionCompleted(false);
    setSessionCorrectCount(0);
    setSessionTotalReviewed(0);

    const deckWords = words.filter((w) => w.deckId === deckId);
    if (deckWords.length === 0) {
      alert('В этой колоде пока нет слов.');
      return;
    }

    const deckStats = getAnkiDeckStats(deckWords, cards, settings);

    if (deckStats.sessionQueue.length === 0) {
      alert('Все запланированные карточки на сегодня уже пройдены!');
      setActiveDeckId(null);
      return;
    }

    setSessionQueue(deckStats.sessionQueue);
    setCurrentIndex(0);
    playSoundEffect('click');
  };

  // Start practice session for specific difficult words
  const handlePracticeDifficult = (difficultWordIds: string[]) => {
    if (difficultWordIds.length === 0) return;
    setActiveDeckId('difficult_practice');
    setSessionCompleted(false);
    setSessionCorrectCount(0);
    setSessionTotalReviewed(0);
    setSessionQueue(shuffleArray(difficultWordIds));
    setCurrentIndex(0);
  };

  // Process word answer in FSRS style
  const handleAnswer = (quality: 1 | 2 | 3 | 4, written: string, isCorrect: boolean) => {
    const currentWordId = sessionQueue[currentIndex];
    if (!currentWordId) return;

    const currentCard = cards[currentWordId] || createInitialCard(currentWordId);
    const updatedCard = calculateNextReview(currentCard, quality, written, settings);
    updateCard(updatedCard);

    setSessionTotalReviewed((prev) => prev + 1);
    if (isCorrect) {
      setSessionCorrectCount((prev) => prev + 1);
    }

    // If "Забыл" (1) or error in Drill mode,
    // re-add this card to the end of the current session so it gets practiced again
    if (quality === 1 || (settings.srsMode === 'drill' && !isCorrect)) {
      setSessionQueue((prev) => [...prev, currentWordId]);
    }

    // Advance to next card
    if (currentIndex + 1 < sessionQueue.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      // Session finished!
      setSessionCompleted(true);
      playSoundEffect('success');
    }
  };

  // Reset progress
  const handleResetProgress = () => {
    resetSrsStorage();
    setCards({});
    alert('Прогресс успешно сброшен!');
  };

  const currentWord = useMemo(() => {
    if (!sessionQueue[currentIndex]) return null;
    return words.find((w) => w.id === sessionQueue[currentIndex]) || null;
  }, [sessionQueue, currentIndex, words]);

  const currentCard = useMemo(() => {
    if (!currentWord) return createInitialCard('');
    return cards[currentWord.id] || createInitialCard(currentWord.id);
  }, [currentWord, cards]);

  const activeDeck = useMemo(() => {
    if (!activeDeckId) return null;
    if (activeDeckId === 'difficult_practice') {
      return {
        id: 'difficult_practice',
        title: 'Работа над ошибками',
        description: 'Сложные слова с частыми ошибками',
        badge: 'Тренажёр',
        color: 'from-amber-500 to-rose-600',
        iconName: 'Flame',
      };
    }
    return allDecks.find((d) => d.id === activeDeckId) || allDecks[0];
  }, [activeDeckId, allDecks]);

  return (
    <div
      id="app-root"
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
        isDark
          ? 'bg-neutral-950 text-neutral-100 selection:bg-indigo-900 selection:text-white'
          : 'bg-slate-50 text-slate-900 selection:bg-indigo-100'
      }`}
    >
      {/* Top Navbar (Static, does not follow scroll on mobile) */}
      <header
        id="app-header"
        className={`relative z-10 px-3.5 sm:px-8 py-3 transition-colors border-b ${
          isDark
            ? 'bg-neutral-950 border-neutral-800'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          {/* Logo / Brand */}
          <div className="flex items-center gap-2.5">
            {activeDeckId && (
              <button
                id="back-to-decks-btn"
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setActiveDeckId(null);
                }}
                className={`p-1.5 rounded-xl border transition-colors mr-1 cursor-pointer ${
                  isDark
                    ? 'border-neutral-800 text-neutral-400 hover:bg-neutral-800 hover:text-white'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                title="Вернуться к колоде"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            <div className="w-9 h-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
              <Keyboard className="w-5 h-5" />
            </div>

            <div>
              <span className="font-extrabold text-base tracking-tight block leading-tight">
                Словарные Слова
              </span>
              <span
                className={`text-[11px] font-medium ${
                  isDark ? 'text-neutral-400' : 'text-slate-400'
                }`}
              >
                {activeDeck ? activeDeck.title : 'Орфографический тренажёр FSRS'}
              </span>
            </div>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Quick theme toggle in header */}
            <button
              id="header-theme-toggle-btn"
              type="button"
              onClick={handleToggleTheme}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'text-neutral-400 hover:bg-neutral-800 hover:text-amber-400'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-600'
              }`}
              title={isDark ? 'Включить светлую тему' : 'Включить чёрную тему'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              id="header-stats-btn"
              type="button"
              onClick={() => {
                playSoundEffect('click');
                setIsStatsOpen(true);
              }}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'text-neutral-400 hover:bg-neutral-800 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
              title="Статистика и прогресс"
            >
              <BarChart3 className="w-4 h-4" />
            </button>

            <button
              id="header-settings-btn"
              type="button"
              onClick={() => {
                playSoundEffect('click');
                setIsSettingsOpen(true);
              }}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'text-neutral-400 hover:bg-neutral-800 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
              title="Настройки"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main id="app-main" className="flex-1 p-4 sm:p-6 md:p-8 flex flex-col justify-center">
        {!activeDeckId ? (
          // View 1: Centered Main Deck with live FSRS stats
          <DeckSelector
            decks={allDecks}
            words={words}
            cards={cards}
            settings={settings}
            onSelectDeck={handleSelectDeck}
          />
        ) : sessionCompleted ? (
          // View 2: Session Completed Summary
          <div
            id="session-completed-card"
            className={`w-full max-w-md mx-auto rounded-3xl p-6 sm:p-8 shadow-xl text-center flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 border ${
              isDark
                ? 'bg-neutral-900 border-neutral-800 text-neutral-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`w-16 h-16 rounded-3xl flex items-center justify-center shadow-lg ${
                isDark
                  ? 'bg-amber-950/60 text-amber-400 shadow-amber-950/40'
                  : 'bg-amber-100 text-amber-600 shadow-amber-100'
              }`}
            >
              <Trophy className="w-8 h-8 animate-bounce" />
            </div>

            <div>
              <h2 className="text-2xl font-black">Отличная работа! 🎉</h2>
              <p
                className={`text-xs mt-1 ${
                  isDark ? 'text-neutral-400' : 'text-slate-500'
                }`}
              >
                Вы успешно завершили текущий сеанс повторений FSRS
              </p>
            </div>

            {/* Session Stats */}
            <div className="grid grid-cols-2 gap-3 w-full my-2">
              <div
                className={`p-3 rounded-2xl border ${
                  isDark
                    ? 'bg-neutral-800/80 border-neutral-700/80'
                    : 'bg-slate-50 border-slate-100'
                }`}
              >
                <span className="text-xl font-black">{sessionTotalReviewed}</span>
                <span
                  className={`text-[11px] block font-medium ${
                    isDark ? 'text-neutral-400' : 'text-slate-400'
                  }`}
                >
                  Слов повторено
                </span>
              </div>

              <div
                className={`p-3 rounded-2xl border ${
                  isDark
                    ? 'bg-emerald-950/40 border-emerald-900/60'
                    : 'bg-emerald-50 border-emerald-100'
                }`}
              >
                <span
                  className={`text-xl font-black ${
                    isDark ? 'text-emerald-300' : 'text-emerald-700'
                  }`}
                >
                  {sessionTotalReviewed > 0
                    ? Math.round((sessionCorrectCount / sessionTotalReviewed) * 100)
                    : 100}
                  %
                </span>
                <span
                  className={`text-[11px] block font-medium ${
                    isDark ? 'text-emerald-400/80' : 'text-emerald-800'
                  }`}
                >
                  Правильно
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 w-full mt-2">
              <button
                id="repeat-session-btn"
                type="button"
                onClick={() => handleSelectDeck(activeDeckId)}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-indigo-500/25 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Повторить ещё раз</span>
              </button>

              <button
                id="finish-session-btn"
                type="button"
                onClick={() => setActiveDeckId(null)}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isDark
                    ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-300'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                Вернуться к колоде
              </button>
            </div>
          </div>
        ) : currentWord ? (
          // View 3: Active Card Review
          <ReviewCard
            key={`${currentWord.id}-${currentIndex}`}
            word={currentWord}
            card={currentCard}
            settings={settings}
            onAnswer={handleAnswer}
            currentIndex={currentIndex}
            totalCards={sessionQueue.length}
          />
        ) : (
          <div
            className={`text-center py-12 ${
              isDark ? 'text-neutral-500' : 'text-slate-400'
            }`}
          >
            Нет доступных слов
          </div>
        )}
      </main>

      {/* Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onResetProgress={handleResetProgress}
        onImportSuccess={handleImportSuccess}
      />

      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        cards={cards}
        words={words}
        settings={settings}
        onPracticeDifficult={handlePracticeDifficult}
      />
    </div>
  );
}
