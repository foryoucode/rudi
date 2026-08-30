import React from 'react';
import {
  X,
  Award,
  AlertTriangle,
  Zap,
  Target,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { SrsCard, VocabularyWord, AppSettings } from '../types';

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  cards: Record<string, SrsCard>;
  words: VocabularyWord[];
  settings?: AppSettings;
  onPracticeDifficult: (difficultWordIds: string[]) => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  isOpen,
  onClose,
  cards,
  words,
  settings,
  onPracticeDifficult,
}) => {
  if (!isOpen) return null;

  const isDark = (settings?.theme ?? 'paper') === 'dark';

  const now = new Date();
  let newCount = 0;
  let learningCount = 0;
  let reviewCount = 0;
  let graduatedCount = 0;
  let overdueCount = 0;
  let totalReviews = 0;
  let correctReviews = 0;
  let totalStability = 0;
  let totalDifficulty = 0;
  let activeCardsCount = 0;

  const difficultWords: Array<{ word: VocabularyWord; lapses: number; difficulty: number }> = [];

  for (const w of words) {
    const card = cards[w.id];
    if (!card || card.state === 'new') {
      newCount += 1;
    } else if (card.state === 'learning') {
      learningCount += 1;
    } else if (card.state === 'review') {
      reviewCount += 1;
    } else if (card.state === 'graduated') {
      graduatedCount += 1;
    }

    if (card && card.history && card.history.length > 0) {
      activeCardsCount += 1;
      totalStability += card.stability || 0;
      totalDifficulty += card.difficulty || 5.0;

      for (const h of card.history) {
        totalReviews += 1;
        if (h.isCorrect) correctReviews += 1;
      }

      if (card.lapses > 0 || (card.difficulty && card.difficulty >= 6.5)) {
        difficultWords.push({
          word: w,
          lapses: card.lapses || 0,
          difficulty: Number((card.difficulty || 5.0).toFixed(1)),
        });
      }

      const dueDate = new Date(card.dueDate);
      if (dueDate <= now) {
        const diffDays = (now.getTime() - dueDate.getTime()) / (24 * 60 * 60 * 1000);
        if (diffDays >= 1.0) {
          overdueCount += 1;
        }
      }
    }
  }

  difficultWords.sort((a, b) => b.lapses - a.lapses || b.difficulty - a.difficulty);

  const avgStability =
    activeCardsCount > 0 ? (totalStability / activeCardsCount).toFixed(1) : '0';
  const avgDifficulty =
    activeCardsCount > 0 ? (totalDifficulty / activeCardsCount).toFixed(1) : '5.0';
  const accuracy = totalReviews > 0 ? Math.round((correctReviews / totalReviews) * 100) : 100;

  return (
    <div
      id="stats-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
    >
      <div
        id="stats-modal-card"
        className={`w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors border ${
          isDark
            ? 'bg-neutral-900 border-neutral-800 text-neutral-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'bg-neutral-950/70 border-neutral-800' : 'bg-slate-50 border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isDark
                  ? 'bg-indigo-950 text-indigo-400 border border-indigo-900'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Статистика памяти FSRS</h2>
              <p
                className={`text-xs ${
                  isDark ? 'text-neutral-400' : 'text-slate-500'
                }`}
              >
                Текущие параметры модели памяти и прогресс
              </p>
            </div>
          </div>

          <button
            id="close-stats-modal-btn"
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
              isDark
                ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/60'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex flex-col gap-4 text-xs">
          {/* Key FSRS Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`p-4 rounded-2xl border flex flex-col gap-1 ${
                isDark
                  ? 'bg-neutral-800/80 border-neutral-700/80'
                  : 'bg-indigo-50/60 border-indigo-100'
              }`}
            >
              <div className="flex items-center gap-1.5 text-indigo-500 font-bold">
                <Clock className="w-4 h-4" />
                <span>Стабильность памяти (S)</span>
              </div>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-black">{avgStability}</span>
                <span
                  className={`text-[11px] font-medium ${
                    isDark ? 'text-neutral-400' : 'text-slate-500'
                  }`}
                >
                  дней
                </span>
              </div>
              <span
                className={`text-[10px] ${
                  isDark ? 'text-neutral-400' : 'text-slate-400'
                }`}
              >
                Средний интервал удержания в долговременной памяти
              </span>
            </div>

            <div
              className={`p-4 rounded-2xl border flex flex-col gap-1 ${
                isDark
                  ? 'bg-neutral-800/80 border-neutral-700/80'
                  : 'bg-amber-50/60 border-amber-100'
              }`}
            >
              <div className="flex items-center gap-1.5 text-amber-500 font-bold">
                <Target className="w-4 h-4" />
                <span>Средняя сложность (D)</span>
              </div>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-black">{avgDifficulty}</span>
                <span
                  className={`text-[11px] font-medium ${
                    isDark ? 'text-neutral-400' : 'text-slate-500'
                  }`}
                >
                  / 10
                </span>
              </div>
              <span
                className={`text-[10px] ${
                  isDark ? 'text-neutral-400' : 'text-slate-400'
                }`}
              >
                Оценка внутренней сложности слов
              </span>
            </div>
          </div>

          {/* Overdue alert if any */}
          {overdueCount > 0 && (
            <div
              className={`flex items-center gap-2 p-3 rounded-2xl border ${
                isDark
                  ? 'bg-rose-950/40 border-rose-900/60 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span className="text-xs font-semibold">
                {overdueCount} {overdueCount === 1 ? 'карточка просрочена' : 'карточек просрочено'} — перенесены на сегодня со штрафом.
              </span>
            </div>
          )}

          {/* FSRS Queue Breakdown */}
          <div className="flex flex-col gap-2">
            <span className="font-bold text-xs">Распределение по стадиям FSRS:</span>
            <div className="grid grid-cols-4 gap-2">
              <div
                className={`p-2.5 rounded-xl border text-center ${
                  isDark
                    ? 'bg-neutral-800 border-neutral-700 text-neutral-200'
                    : 'bg-slate-100 border-slate-200 text-slate-800'
                }`}
              >
                <span className="font-bold text-sm block">{newCount}</span>
                <span
                  className={`text-[10px] font-medium ${
                    isDark ? 'text-neutral-400' : 'text-slate-500'
                  }`}
                >
                  Новые
                </span>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-center ${
                  isDark
                    ? 'bg-amber-950/40 border-amber-900/60 text-amber-300'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <span className="font-bold text-sm block">{learningCount}</span>
                <span
                  className={`text-[10px] font-medium ${
                    isDark ? 'text-amber-400/80' : 'text-amber-700'
                  }`}
                >
                  Обучение
                </span>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-center ${
                  isDark
                    ? 'bg-blue-950/40 border-blue-900/60 text-blue-300'
                    : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}
              >
                <span className="font-bold text-sm block">{reviewCount}</span>
                <span
                  className={`text-[10px] font-medium ${
                    isDark ? 'text-blue-400/80' : 'text-blue-700'
                  }`}
                >
                  Повторение
                </span>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-center ${
                  isDark
                    ? 'bg-emerald-950/40 border-emerald-900/60 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <span className="font-bold text-sm block">{graduatedCount}</span>
                <span
                  className={`text-[10px] font-medium ${
                    isDark ? 'text-emerald-400/80' : 'text-emerald-700'
                  }`}
                >
                  Освоено
                </span>
              </div>
            </div>
          </div>

          {/* Accuracy & Total Reviews */}
          <div
            className={`flex items-center justify-between p-3 rounded-2xl border ${
              isDark
                ? 'bg-neutral-800/80 border-neutral-700/80'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <span
              className={`font-semibold ${
                isDark ? 'text-neutral-300' : 'text-slate-700'
              }`}
            >
              Общая точность ответов:
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold">{accuracy}%</span>
              <span
                className={`text-[11px] ${
                  isDark ? 'text-neutral-400' : 'text-slate-400'
                }`}
              >
                ({correctReviews} из {totalReviews})
              </span>
            </div>
          </div>

          {/* Difficult Words / Mistakes List */}
          <div
            className={`flex flex-col gap-2 pt-2 border-t ${
              isDark ? 'border-neutral-800' : 'border-slate-100'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-rose-500" />
                <span>Трудные слова с забыванием ({difficultWords.length}):</span>
              </span>

              {difficultWords.length > 0 && (
                <button
                  id="practice-difficult-btn"
                  type="button"
                  onClick={() => {
                    onPracticeDifficult(difficultWords.map((d) => d.word.id));
                    onClose();
                  }}
                  className={`text-xs font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    isDark
                      ? 'text-indigo-400 bg-indigo-950/60 hover:bg-indigo-900/60'
                      : 'text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100'
                  }`}
                >
                  Отработать трудные
                </button>
              )}
            </div>

            {difficultWords.length === 0 ? (
              <p
                className={`italic text-center py-4 rounded-xl ${
                  isDark
                    ? 'text-neutral-500 bg-neutral-800/50'
                    : 'text-slate-400 bg-slate-50'
                }`}
              >
                Отлично! Забытых или трудных слов нет.
              </p>
            ) : (
              <div
                className={`max-h-36 overflow-y-auto flex flex-col gap-1.5 p-2 rounded-2xl border ${
                  isDark
                    ? 'bg-neutral-950 border-neutral-800'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                {difficultWords.slice(0, 15).map(({ word, lapses, difficulty }) => (
                  <div
                    key={word.id}
                    className={`flex items-center justify-between px-3 py-1.5 rounded-xl border shadow-2xs ${
                      isDark
                        ? 'bg-neutral-900 border-neutral-800'
                        : 'bg-white border-slate-100'
                    }`}
                  >
                    <span className="font-bold text-xs">{word.word}</span>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span
                        className={isDark ? 'text-neutral-400' : 'text-slate-500'}
                      >
                        Сложность D: {difficulty}
                      </span>
                      <span
                        className={`font-bold px-2 py-0.5 rounded ${
                          isDark
                            ? 'text-rose-300 bg-rose-950/80'
                            : 'text-rose-700 bg-rose-50'
                        }`}
                      >
                        Забыл: {lapses}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-end px-6 py-4 border-t ${
            isDark ? 'border-neutral-800 bg-neutral-950/70' : 'border-slate-100 bg-slate-50'
          }`}
        >
          <button
            id="close-stats-footer-btn"
            type="button"
            onClick={onClose}
            className={`py-2 px-5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              isDark
                ? 'bg-neutral-800 hover:bg-neutral-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
