import React from 'react';
import {
  BookOpen,
  Play,
  TrendingUp,
  Sparkles,
  Keyboard,
  ShieldCheck,
  Zap,
  AlertCircle,
} from 'lucide-react';
import { Deck, VocabularyWord, SrsCard, AppSettings } from '../types';
import { getAnkiDeckStats } from '../utils/srs';

interface DeckSelectorProps {
  decks: Deck[];
  words: VocabularyWord[];
  cards: Record<string, SrsCard>;
  settings: AppSettings;
  onSelectDeck: (deckId: string) => void;
}

export const DeckSelector: React.FC<DeckSelectorProps> = ({
  decks,
  words,
  cards,
  settings,
  onSelectDeck,
}) => {
  const isDark = (settings.theme ?? 'paper') === 'dark';

  const mainDeck = decks[0] || {
    id: 'main',
    title: 'Основная колода',
    description: 'Полный словарь (750+ словарных слов русского языка)',
    badge: 'Словарь 750+',
    color: 'from-indigo-600 to-violet-600',
    iconName: 'BookOpen',
  };

  const stats = getAnkiDeckStats(words, cards, settings);
  const totalWordsCount = words.length;
  const percent = totalWordsCount > 0 ? Math.round((stats.learnedCount / totalWordsCount) * 100) : 0;

  return (
    <div id="deck-selector-view" className="w-full max-w-xl mx-auto flex flex-col items-center justify-center gap-6 my-auto">
      {/* Centered Main Deck Card */}
      <div
        id="main-deck-container"
        className={`w-full rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col gap-6 text-center items-center relative overflow-hidden transition-colors border ${
          isDark
            ? 'bg-neutral-900 border-neutral-800 text-neutral-100 shadow-neutral-950/80'
            : 'bg-white border-slate-200/90 text-slate-900 shadow-slate-100/90'
        }`}
      >
        {/* Decorative subtle background gradient */}
        <div
          className={`absolute -top-24 -right-24 w-56 h-56 rounded-full blur-3xl pointer-events-none ${
            isDark ? 'bg-indigo-950/40' : 'bg-indigo-50'
          }`}
        />
        <div
          className={`absolute -bottom-24 -left-24 w-56 h-56 rounded-full blur-3xl pointer-events-none ${
            isDark ? 'bg-violet-950/30' : 'bg-violet-50'
          }`}
        />

        {/* Deck Header Badge & Icon */}
        <div className="flex flex-col items-center gap-3 relative z-10">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25">
            <BookOpen className="w-8 h-8" />
          </div>

          <div>
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2 border ${
                isDark
                  ? 'bg-indigo-950/80 border-indigo-900/80 text-indigo-300'
                  : 'bg-indigo-50 border-indigo-200/60 text-indigo-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>Орфографический тренажёр FSRS</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {mainDeck.title}
            </h1>
            <p
              className={`text-xs sm:text-sm max-w-md mt-1.5 leading-relaxed ${
                isDark ? 'text-neutral-400' : 'text-slate-500'
              }`}
            >
              Слушайте произношение слова и печатайте по буквам. Алгоритм FSRS рассчитывает стабильность памяти и автоматически назначает повторения.
            </p>
          </div>
        </div>

        {/* Features badges */}
        <div className="flex items-center justify-center gap-2 flex-wrap text-xs">
          <span
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl border font-medium ${
              isDark
                ? 'bg-neutral-800/80 border-neutral-700 text-neutral-300'
                : 'bg-slate-50 border-slate-200/70 text-slate-600'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5 text-indigo-400" />
            Побуквенный ввод
          </span>
          <span
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl border font-medium ${
              isDark
                ? 'bg-emerald-950/40 border-emerald-900/60 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200/60 text-emerald-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Без подсказок Т9
          </span>
          <span
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl border font-medium ${
              isDark
                ? 'bg-indigo-950/50 border-indigo-900/60 text-indigo-300'
                : 'bg-indigo-50 border-indigo-200/60 text-indigo-800'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-indigo-400" />
            Алгоритм FSRS
          </span>
        </div>

        {/* Overdue Alert banner if overdue cards exist */}
        {stats.overdueCount > 0 && (
          <div
            className={`w-full p-3 rounded-2xl flex items-center justify-between text-xs text-left relative z-10 border ${
              isDark
                ? 'bg-rose-950/40 border-rose-900/70 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <div>
                <span className="font-bold">
                  Просрочено {stats.overdueCount} {stats.overdueCount === 1 ? 'слово' : 'слов'}
                </span>
                <p
                  className={`text-[11px] ${
                    isDark ? 'text-rose-400/80' : 'text-rose-700/80'
                  }`}
                >
                  Перенесены со вчерашнего дня и включены в начало тренировки.
                </p>
              </div>
            </div>
            <span
              className={`font-bold px-2 py-0.5 rounded-lg text-[10px] ${
                isDark ? 'bg-rose-900/60 text-rose-200' : 'bg-rose-100 text-rose-900'
              }`}
            >
              Приоритет
            </span>
          </div>
        )}

        {/* Progress bar */}
        <div
          className={`w-full p-4 rounded-2xl border flex flex-col gap-2 relative z-10 ${
            isDark
              ? 'bg-neutral-800/80 border-neutral-700/80'
              : 'bg-slate-50 border-slate-100'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span
              className={`flex items-center gap-1 ${
                isDark ? 'text-neutral-300' : 'text-slate-600'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
              Освоение словаря
            </span>
            <span className="text-indigo-500 font-bold">{percent}%</span>
          </div>

          <div
            className={`w-full h-2.5 rounded-full overflow-hidden ${
              isDark ? 'bg-neutral-900' : 'bg-slate-200'
            }`}
          >
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div
            className={`flex items-center justify-between text-[11px] mt-0.5 ${
              isDark ? 'text-neutral-500' : 'text-slate-400'
            }`}
          >
            <span>Освоено (FSRS): {stats.learnedCount} слов</span>
            <span>Всего: {totalWordsCount} слов</span>
          </div>
        </div>

        {/* Quick Stats Grid with FSRS breakdown */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full relative z-10">
          <div
            className={`p-3 rounded-2xl border flex flex-col items-center justify-center ${
              isDark
                ? 'bg-neutral-800/80 border-neutral-700/80'
                : 'bg-slate-50 border-slate-100'
            }`}
          >
            <span className="text-lg sm:text-xl font-extrabold">{totalWordsCount}</span>
            <span
              className={`text-[10px] font-medium mt-0.5 ${
                isDark ? 'text-neutral-400' : 'text-slate-400'
              }`}
            >
              Слов в колоде
            </span>
          </div>

          <div
            className={`p-3 rounded-2xl border flex flex-col items-center justify-center ${
              isDark
                ? 'bg-indigo-950/40 border-indigo-900/60'
                : 'bg-indigo-50/70 border-indigo-100'
            }`}
          >
            <span
              className={`text-lg sm:text-xl font-extrabold ${
                isDark ? 'text-indigo-300' : 'text-indigo-950'
              }`}
            >
              {stats.totalDueToday}
            </span>
            <span
              className={`text-[10px] font-medium mt-0.5 ${
                isDark ? 'text-indigo-400' : 'text-indigo-700'
              }`}
            >
              На сегодня
            </span>
            <div
              className={`flex items-center gap-1 text-[9px] font-bold mt-1 ${
                isDark ? 'text-indigo-400/80' : 'text-indigo-600/80'
              }`}
            >
              <span title="Новые слова">{stats.newDueToday} нов.</span>
              <span>•</span>
              <span title="Повторения">{stats.reviewsDueToday} повт.</span>
            </div>
          </div>

          <div
            className={`p-3 rounded-2xl border flex flex-col items-center justify-center ${
              isDark
                ? 'bg-emerald-950/40 border-emerald-900/60'
                : 'bg-emerald-50/70 border-emerald-100'
            }`}
          >
            <span
              className={`text-lg sm:text-xl font-extrabold ${
                isDark ? 'text-emerald-300' : 'text-emerald-900'
              }`}
            >
              {stats.learnedCount}
            </span>
            <span
              className={`text-[10px] font-medium mt-0.5 ${
                isDark ? 'text-emerald-400/80' : 'text-emerald-700/80'
              }`}
            >
              Освоено
            </span>
          </div>
        </div>

        {/* Primary Action Button */}
        <button
          id="start-training-main-btn"
          type="button"
          onClick={() => onSelectDeck(mainDeck.id)}
          className="w-full py-4 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-base flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-indigo-500/25 active:scale-98 relative z-10 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>
            {stats.totalDueToday > 0
              ? `Начать тренировку (${stats.totalDueToday} ${
                  stats.totalDueToday === 1
                    ? 'слово'
                    : stats.totalDueToday < 5
                    ? 'слова'
                    : 'слов'
                })`
              : 'Повторить колоду'}
          </span>
        </button>
      </div>
    </div>
  );
};
