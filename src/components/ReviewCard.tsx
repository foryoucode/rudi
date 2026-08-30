import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  Volume2,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  Lightbulb,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { VocabularyWord, SrsCard, AppSettings, CheckResult } from '../types';
import { KeyboardInputBox } from './KeyboardInputBox';
import { pronounceRussianWord, playSoundEffect } from '../utils/audio';
import { calculateCharDiff, isRussianSpellingCorrect } from '../utils/diff';
import { getIntervalPreview, getCardCurrentRetrievability } from '../utils/srs';

interface ReviewCardProps {
  word: VocabularyWord;
  card: SrsCard;
  settings: AppSettings;
  onAnswer: (quality: 1 | 2 | 3 | 4, written: string, isCorrect: boolean) => void;
  currentIndex: number;
  totalCards: number;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({
  word,
  card,
  settings,
  onAnswer,
  currentIndex,
  totalCards,
}) => {
  const isDark = (settings.theme ?? 'paper') === 'dark';

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [keyboardInput, setKeyboardInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);

  // Reset card state when word changes
  useEffect(() => {
    setCheckResult(null);
    setKeyboardInput('');
    setShowHint(false);

    // Auto-play audio on new word if enabled
    if (settings.autoPlayAudio) {
      const timer = setTimeout(() => {
        handlePlayAudio(settings.speechRate);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [word.id, settings.autoPlayAudio, settings.speechRate]);

  // Global hotkeys for FSRS rating buttons (1, 2, 3, 4)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!checkResult) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const quality = parseInt(e.key) as 1 | 2 | 3 | 4;
        handleRate(quality);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [checkResult]);

  // Play audio pronunciation
  const handlePlayAudio = async (rate?: number) => {
    if (isPlayingAudio) return;
    setIsPlayingAudio(true);
    try {
      await pronounceRussianWord(
        word.word,
        rate ?? settings.speechRate,
        settings.selectedWebVoice
      );
    } catch (e) {
      console.warn('Speech playback error', e);
    } finally {
      setIsPlayingAudio(false);
    }
  };

  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#4f46e5', '#10b981', '#f59e0b'],
      });
    } catch (e) {}
  };

  // Submit and verify written answer (treating 'е' and 'ё' as identical)
  const handleCheck = () => {
    const trimmedInput = keyboardInput.trim().toLowerCase();
    if (trimmedInput.length === 0) return;

    setIsChecking(true);

    const isCorrect = isRussianSpellingCorrect(trimmedInput, word.word);
    const diff = calculateCharDiff(trimmedInput, word.word);

    const result: CheckResult = {
      isCorrect,
      expectedWord: word.word,
      recognizedWord: trimmedInput,
      charDiff: diff,
      notes: isCorrect ? 'Написано абсолютно верно!' : 'Есть орфографическая ошибка',
    };

    setCheckResult(result);
    setIsChecking(false);

    if (isCorrect) {
      if (settings.soundEffects) playSoundEffect('success');
      triggerConfetti();
    } else {
      if (settings.soundEffects) playSoundEffect('error');
    }
  };

  // Manual self-check override
  const handleManualOverride = (correct: boolean) => {
    if (!checkResult) return;
    const updatedRecognized = correct ? word.word : checkResult.recognizedWord;
    const diff = calculateCharDiff(updatedRecognized, word.word);
    setCheckResult({
      ...checkResult,
      isCorrect: correct,
      recognizedWord: updatedRecognized,
      charDiff: diff,
      notes: correct ? 'Засчитано вручную.' : 'Отмечено как ошибка.',
    });
    if (correct) {
      if (settings.soundEffects) playSoundEffect('success');
      triggerConfetti();
    } else {
      if (settings.soundEffects) playSoundEffect('error');
    }
  };

  // Retry typing for this card
  const handleRetry = () => {
    playSoundEffect('click');
    setCheckResult(null);
    setKeyboardInput('');
    handlePlayAudio();
  };

  // FSRS rating button click
  const handleRate = (quality: 1 | 2 | 3 | 4) => {
    playSoundEffect('click');
    onAnswer(quality, checkResult?.recognizedWord || '', checkResult?.isCorrect || false);
  };

  // Render stressed word with accent mark
  const renderStressedWord = () => {
    const chars = word.word.split('');
    const stressIdx = word.stressIndex ?? -1;

    return (
      <span
        className={`font-serif tracking-wider text-3xl sm:text-4xl font-bold ${
          isDark ? 'text-white' : 'text-slate-900'
        }`}
      >
        {chars.map((char, i) => {
          const isStressed = i === stressIdx || (stressIdx === -1 && char === word.stressedLetter);
          return (
            <span
              key={i}
              className={`inline-block relative ${
                isStressed ? 'text-indigo-400 font-extrabold' : ''
              }`}
            >
              {char}
              {isStressed && (
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-xs font-black text-indigo-400 select-none">
                  ́
                </span>
              )}
            </span>
          );
        })}
      </span>
    );
  };

  return (
    <div
      id="review-card"
      className={`w-full max-w-2xl mx-auto flex flex-col gap-3 sm:gap-4 rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 shadow-xl transition-all border ${
        isDark
          ? 'bg-neutral-900 border-neutral-800 text-neutral-100 shadow-neutral-950/80'
          : 'bg-white border-slate-200/80 text-slate-900 shadow-slate-100/80'
      }`}
    >
      {/* Header Info & Progress */}
      <div
        id="card-header"
        className={`flex items-center justify-between text-xs ${
          isDark ? 'text-neutral-400' : 'text-slate-400'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <span
            className={`font-semibold px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[11px] sm:text-xs ${
              isDark ? 'text-neutral-300 bg-neutral-800' : 'text-slate-600 bg-slate-100'
            }`}
          >
            Слово {currentIndex + 1} из {totalCards}
          </span>
          {card.state === 'new' && (
            <span
              className={`font-medium px-2 py-0.5 rounded-full border text-[10px] sm:text-xs ${
                isDark
                  ? 'bg-emerald-950/40 text-emerald-300 border-emerald-900/60'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              Новое
            </span>
          )}
          {card.state === 'learning' && (
            <span
              className={`font-medium px-2 py-0.5 rounded-full border text-[10px] sm:text-xs ${
                isDark
                  ? 'bg-amber-950/40 text-amber-300 border-amber-900/60'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              Изучение
            </span>
          )}
          {card.state === 'review' && (
            <span
              className={`font-medium px-2 py-0.5 rounded-full border text-[10px] sm:text-xs ${
                isDark
                  ? 'bg-indigo-950/40 text-indigo-300 border-indigo-900/60'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
            >
              Повторение (FSRS)
            </span>
          )}
          {card.state === 'graduated' && (
            <span
              className={`font-medium px-2 py-0.5 rounded-full border text-[10px] sm:text-xs ${
                isDark
                  ? 'bg-emerald-950/40 text-emerald-300 border-emerald-900/60'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              Выучено
            </span>
          )}

          {/* Overdue check */}
          {card.state !== 'new' && card.dueDate && new Date(card.dueDate) < new Date() && (
            <span
              className={`font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 text-[10px] sm:text-xs ${
                isDark
                  ? 'bg-rose-950/40 text-rose-300 border-rose-900/60'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <AlertCircle className="w-3 h-3 text-rose-500" />
              <span>Просрочено</span>
            </span>
          )}
        </div>

        {/* FSRS Metrics preview pill */}
        {card.stability > 0 && (
          <div
            className={`hidden sm:flex items-center gap-2 text-[11px] font-mono px-2 py-0.5 rounded-xl border ${
              isDark
                ? 'text-neutral-400 bg-neutral-800/80 border-neutral-700'
                : 'text-slate-500 bg-slate-50 border-slate-200'
            }`}
            title="FSRS параметры: Стабильность S (дней) и Сложность D"
          >
            <span title="Стабильность памяти (в днях)">S: <strong>{card.stability}д</strong></span>
            <span>•</span>
            <span title="Сложность карточки (от 1.0 до 10.0)">D: <strong>{card.difficulty}</strong></span>
            <span>•</span>
            <span title="Текущая вероятность вспомнить">R: <strong>{getCardCurrentRetrievability(card)}%</strong></span>
          </div>
        )}
      </div>

      {/* Primary Audio Prompt Stage (Compact on mobile) */}
      <div
        id="audio-stage"
        className={`flex flex-col items-center justify-center py-2 sm:py-4 rounded-xl sm:rounded-2xl border p-3 sm:p-4 transition-colors ${
          isDark
            ? 'bg-gradient-to-b from-neutral-850 to-neutral-900 border-neutral-800'
            : 'bg-gradient-to-b from-slate-50 to-indigo-50/30 border-slate-100'
        }`}
      >
        <p
          className={`text-[11px] sm:text-xs font-semibold uppercase tracking-wider mb-2 sm:mb-3 ${
            isDark ? 'text-indigo-400' : 'text-indigo-900/60'
          }`}
        >
          Послушайте произношение:
        </p>

        {/* Audio Playback Button */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            id="play-audio-main-btn"
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handlePlayAudio(settings.speechRate)}
            disabled={isPlayingAudio}
            className={`group relative flex items-center justify-center w-14 h-14 sm:w-20 sm:h-20 rounded-full transition-all duration-300 cursor-pointer ${
              isPlayingAudio
                ? 'bg-indigo-600 text-white scale-105 shadow-xl shadow-indigo-500/30 ring-6 sm:ring-8 ring-indigo-500/20'
                : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:scale-105 shadow-lg shadow-indigo-500/25 active:scale-95'
            }`}
            title="Воспроизвести слово голосом"
          >
            <Volume2 className={`w-7 h-7 sm:w-9 sm:h-9 ${isPlayingAudio ? 'animate-pulse' : ''}`} />
          </button>

          {/* Slow speed replay button */}
          <button
            id="play-audio-slow-btn"
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handlePlayAudio(0.7)}
            disabled={isPlayingAudio}
            className={`flex flex-col items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl border active:scale-95 transition-all shadow-xs cursor-pointer ${
              isDark
                ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-750 hover:text-indigo-400'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-indigo-600'
            }`}
            title="Произнести медленно (0.7x)"
          >
            <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="text-[9px] sm:text-[10px] font-bold mt-0.5">0.7x</span>
          </button>
        </div>

        {/* Context / Meaning Hint */}
        {word.definition && (
          <div className="mt-2 sm:mt-3">
            {!showHint ? (
              <button
                id="toggle-hint-btn"
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowHint(true)}
                className={`flex items-center gap-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                  isDark
                    ? 'text-indigo-400 hover:text-indigo-300'
                    : 'text-indigo-600 hover:text-indigo-800'
                }`}
              >
                <Lightbulb className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Показать подсказку значения</span>
              </button>
            ) : (
              <div
                className={`border rounded-xl p-2 sm:p-2.5 text-[11px] sm:text-xs text-center max-w-md animate-in fade-in ${
                  isDark
                    ? 'bg-indigo-950/40 border-indigo-900/60 text-indigo-200'
                    : 'bg-indigo-50/80 border-indigo-100 text-indigo-950'
                }`}
              >
                <span className="font-semibold block mb-0.5">Значение:</span>
                <p className={isDark ? 'text-neutral-300' : 'text-slate-700'}>{word.definition}</p>
                {word.example && (
                  <p
                    className={`italic mt-1 font-serif text-xs sm:text-[13px] ${
                      isDark ? 'text-indigo-300/80' : 'text-indigo-900/80'
                    }`}
                  >
                    «{word.example}»
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input Stage: Dynamic Letter-by-Letter Boxes */}
      {!checkResult && (
        <div id="writing-input-stage" className="flex flex-col gap-2.5 sm:gap-3">
          <KeyboardInputBox
            wordLength={word.word.length}
            value={keyboardInput}
            onChange={(val) => setKeyboardInput(val)}
            onSubmit={handleCheck}
            disabled={isChecking}
            theme={isDark ? 'dark' : 'paper'}
          />

          {/* Submit / Check button */}
          <button
            id="check-spelling-btn"
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleCheck}
            disabled={isChecking || keyboardInput.trim().length === 0}
            className={`w-full py-3 sm:py-3.5 px-4 sm:px-6 rounded-xl sm:rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all shadow-md active:scale-98 ${
              keyboardInput.trim().length > 0
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/25 cursor-pointer'
                : isDark
                ? 'bg-neutral-800 text-neutral-600 border border-neutral-700 cursor-not-allowed shadow-none'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed shadow-none'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Проверить написание (Enter)</span>
          </button>
        </div>
      )}

      {/* Evaluation Feedback Stage */}
      {checkResult && (
        <div
          id="evaluation-feedback-stage"
          className="flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300"
        >
          {/* Header Banner: Like / Dislike */}
          <div
            id="feedback-banner"
            className={`flex items-center justify-between p-4 rounded-2xl border ${
              checkResult.isCorrect
                ? isDark
                  ? 'bg-emerald-950/40 border-emerald-900/60 text-emerald-200'
                  : 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                : isDark
                ? 'bg-rose-950/40 border-rose-900/60 text-rose-200'
                : 'bg-rose-50/90 border-rose-200 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs ${
                  checkResult.isCorrect
                    ? 'bg-emerald-600 text-white shadow-emerald-500/25'
                    : 'bg-rose-600 text-white shadow-rose-500/25'
                }`}
              >
                {checkResult.isCorrect ? (
                  <ThumbsUp className="w-6 h-6 animate-bounce" />
                ) : (
                  <ThumbsDown className="w-6 h-6" />
                )}
              </div>
              <div>
                <h4 className="text-base font-bold">
                  {checkResult.isCorrect
                    ? 'Верно! Отличная память!'
                    : 'Ошибка в написании слова'}
                </h4>
                <p className="text-xs opacity-80">
                  {checkResult.isCorrect
                    ? 'Слово написано орфографически правильно'
                    : 'Обратите внимание на подсвеченные буквы ниже'}
                </p>
              </div>
            </div>

            {/* Replay voice button */}
            <button
              id="replay-after-check-btn"
              type="button"
              onClick={() => handlePlayAudio(settings.speechRate)}
              className={`p-2 rounded-xl border transition-colors shadow-2xs cursor-pointer ${
                isDark
                  ? 'bg-neutral-850 border-neutral-700 text-neutral-300 hover:bg-neutral-800'
                  : 'bg-white/80 border-slate-200 text-slate-700 hover:bg-white'
              }`}
              title="Повторить произношение"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          {/* Stressed Correct Word Display with Accents & Orthograms */}
          <div
            id="correct-spelling-display"
            className={`flex flex-col items-center justify-center p-5 border rounded-2xl text-center ${
              isDark
                ? 'bg-neutral-850 border-neutral-800'
                : 'bg-gradient-to-b from-slate-50 to-white border-slate-200'
            }`}
          >
            <span
              className={`text-xs font-semibold uppercase tracking-widest mb-1 ${
                isDark ? 'text-neutral-500' : 'text-slate-400'
              }`}
            >
              Эталонное словарное написание:
            </span>
            {renderStressedWord()}

            {/* Orthogram badge */}
            {word.difficultLetters && (
              <div
                className={`mt-3 flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border ${
                  isDark
                    ? 'bg-amber-950/50 border-amber-900/70 text-amber-300'
                    : 'bg-amber-50 border-amber-200/80 text-amber-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Запоминаемая орфограмма:{' '}
                  <strong className="font-bold underline decoration-amber-500">
                    «{word.difficultLetters}»
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Letter Diff Comparison */}
          <div
            id="letter-diff-box"
            className={`border rounded-2xl p-4 ${
              isDark ? 'bg-neutral-850 border-neutral-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex flex-col gap-2">
              <div
                className={`flex items-center justify-between text-xs ${
                  isDark ? 'text-neutral-400' : 'text-slate-500'
                }`}
              >
                <span>Ваш ввод по буквам:</span>
                <span
                  className={`font-mono px-2 py-0.5 rounded font-bold ${
                    isDark
                      ? 'bg-neutral-800 text-neutral-200'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  «{checkResult.recognizedWord}»
                </span>
              </div>

              {/* Visual letter boxes */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 py-2">
                {checkResult.charDiff.map((item, idx) => (
                  <div
                    key={idx}
                    className={`w-9 h-12 sm:w-11 sm:h-14 rounded-xl flex flex-col items-center justify-center font-mono font-bold text-sm sm:text-base border-2 transition-all ${
                      item.status === 'correct'
                        ? isDark
                          ? 'bg-emerald-950/40 border-emerald-500 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-400 text-emerald-800'
                        : item.status === 'wrong'
                        ? isDark
                          ? 'bg-rose-950/40 border-rose-500 text-rose-300 animate-pulse'
                          : 'bg-rose-50 border-rose-500 text-rose-800 animate-pulse'
                        : item.status === 'missing'
                        ? isDark
                          ? 'bg-amber-950/40 border-amber-500 text-amber-300 border-dashed'
                          : 'bg-amber-50 border-amber-400 text-amber-800 border-dashed'
                        : isDark
                        ? 'bg-neutral-800 border-neutral-700 text-neutral-400'
                        : 'bg-slate-100 border-slate-300 text-slate-500'
                    }`}
                  >
                    <span>{item.char || '—'}</span>
                    {item.expectedChar && item.status !== 'correct' && (
                      <span
                        className={`text-[9px] font-bold ${
                          isDark ? 'text-emerald-400' : 'text-emerald-700'
                        }`}
                      >
                        ↓{item.expectedChar}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Self-check manual override */}
          <div
            id="self-check-override-bar"
            className={`flex items-center justify-between p-2.5 rounded-xl text-xs border ${
              isDark
                ? 'bg-neutral-800/80 border-neutral-700 text-neutral-300'
                : 'bg-slate-100/90 border-slate-200/80 text-slate-600'
            }`}
          >
            <span className="font-medium">Самопроверка:</span>
            <div>
              {!checkResult.isCorrect ? (
                <button
                  id="override-correct-btn"
                  type="button"
                  onClick={() => handleManualOverride(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  title="Засчитать ответ как верный"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>Я написал правильно (Засчитать)</span>
                </button>
              ) : (
                <button
                  id="override-wrong-btn"
                  type="button"
                  onClick={() => handleManualOverride(false)}
                  className={`px-3 py-1.5 rounded-lg border font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer ${
                    isDark
                      ? 'bg-neutral-900 border-rose-900/60 text-rose-400 hover:bg-rose-950/40'
                      : 'bg-white border-rose-200 hover:bg-rose-50 text-rose-700'
                  }`}
                  title="Отметить как ошибку"
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                  <span>Отметить как ошибку</span>
                </button>
              )}
            </div>
          </div>

          {/* FSRS 4-Button Spaced Repetition Rating */}
          <div
            id="anki-grading-section"
            className={`flex flex-col gap-2 pt-2 border-t ${
              isDark ? 'border-neutral-800' : 'border-slate-100'
            }`}
          >
            <div
              className={`flex items-center justify-between text-xs ${
                isDark ? 'text-neutral-400' : 'text-slate-500'
              }`}
            >
              <span className={`font-semibold ${isDark ? 'text-neutral-200' : 'text-slate-700'}`}>
                Оценка запоминания (FSRS):
              </span>
              <button
                type="button"
                onClick={handleRetry}
                className={`flex items-center gap-1 font-medium cursor-pointer ${
                  isDark
                    ? 'text-neutral-400 hover:text-indigo-400'
                    : 'text-slate-500 hover:text-indigo-600'
                }`}
              >
                <RotateCcw className="w-3 h-3" />
                <span>Написать заново</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Again (1) - Забыл */}
              <button
                id="anki-rate-again"
                type="button"
                onClick={() => handleRate(1)}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-all hover:scale-102 active:scale-98 cursor-pointer group ${
                  isDark
                    ? 'border-rose-900/60 bg-rose-950/30 hover:bg-rose-950/60 text-rose-200'
                    : 'border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-900'
                }`}
                title="Не смог вспомнить ответ. Сброс на повторное обучение."
              >
                <span className="font-extrabold text-sm group-hover:underline">Забыл (1)</span>
                <span
                  className={`text-[10px] font-bold mt-0.5 ${
                    isDark ? 'text-rose-400' : 'text-rose-700'
                  }`}
                >
                  {getIntervalPreview(card, 1, settings)}
                </span>
              </button>

              {/* Hard (2) - Трудно */}
              <button
                id="anki-rate-hard"
                type="button"
                onClick={() => handleRate(2)}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-all hover:scale-102 active:scale-98 cursor-pointer group ${
                  isDark
                    ? 'border-amber-900/60 bg-amber-950/30 hover:bg-amber-950/60 text-amber-200'
                    : 'border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-900'
                }`}
                title="Вспомнил с большим трудом. Небольшой интервал."
              >
                <span className="font-extrabold text-sm group-hover:underline">Трудно (2)</span>
                <span
                  className={`text-[10px] font-bold mt-0.5 ${
                    isDark ? 'text-amber-400' : 'text-amber-700'
                  }`}
                >
                  {getIntervalPreview(card, 2, settings)}
                </span>
              </button>

              {/* Good (3) - Хорошо */}
              <button
                id="anki-rate-good"
                type="button"
                onClick={() => handleRate(3)}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-all hover:scale-102 active:scale-98 shadow-xs cursor-pointer group ${
                  isDark
                    ? 'border-emerald-700/60 bg-emerald-950/40 hover:bg-emerald-950/70 text-emerald-200'
                    : 'border-emerald-300 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-950'
                }`}
                title="Стандартный успешный ответ. Интервал растёт по базовому плану."
              >
                <span
                  className={`font-extrabold text-sm group-hover:underline ${
                    isDark ? 'text-emerald-300' : 'text-emerald-800'
                  }`}
                >
                  Хорошо (3)
                </span>
                <span
                  className={`text-[10px] font-bold mt-0.5 ${
                    isDark ? 'text-emerald-400' : 'text-emerald-700'
                  }`}
                >
                  {getIntervalPreview(card, 3, settings)}
                </span>
              </button>

              {/* Easy (4) - Легко */}
              <button
                id="anki-rate-easy"
                type="button"
                onClick={() => handleRate(4)}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-all hover:scale-102 active:scale-98 cursor-pointer group ${
                  isDark
                    ? 'border-blue-900/60 bg-blue-950/30 hover:bg-blue-950/60 text-blue-200'
                    : 'border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-900'
                }`}
                title="Моментальный безошибочный ответ. Максимальный интервал."
              >
                <span
                  className={`font-extrabold text-sm group-hover:underline ${
                    isDark ? 'text-blue-300' : 'text-blue-800'
                  }`}
                >
                  Легко (4)
                </span>
                <span
                  className={`text-[10px] font-bold mt-0.5 ${
                    isDark ? 'text-blue-400' : 'text-blue-700'
                  }`}
                >
                  {getIntervalPreview(card, 4, settings)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
