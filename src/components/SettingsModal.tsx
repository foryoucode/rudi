import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Settings,
  Volume2,
  Sliders,
  Check,
  Trash2,
  Shuffle,
  Target,
  Moon,
  Sun,
  Download,
  Upload,
  FileJson,
  CheckCircle2,
  AlertCircle,
  Play,
  Square,
  Sparkles,
  Smartphone,
  Info,
} from 'lucide-react';
import { AppSettings } from '../types';
import {
  getRussianWebVoices,
  getVoiceEngineInfo,
  isSamsungVoice,
  playSoundEffect,
  speakWordWeb,
  stopSpeaking,
} from '../utils/audio';
import { exportAllData, importAllData } from '../utils/cookie';

const FIXED_SAMPLE_PHRASE = 'Корабль, вокзал, пассажир, коллекция, иллюстрация.';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (newSettings: AppSettings) => void;
  onResetProgress: () => void;
  onImportSuccess?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onResetProgress,
  onImportSuccess,
}) => {
  const [local, setLocal] = useState<AppSettings>(settings);
  const [webVoices, setWebVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [playingVoiceUri, setPlayingVoiceUri] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocal(settings);
    setExportMessage(null);
    setImportMessage(null);
    setPlayingVoiceUri(null);
    stopSpeaking();
  }, [settings, isOpen]);

  // Load voices and listen to dynamic voice loading in Chrome/Safari/Firefox
  useEffect(() => {
    const updateVoices = () => {
      const voices = getRussianWebVoices();
      setWebVoices(voices);
    };

    updateVoices();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }

    return () => {
      stopSpeaking();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isDark = (local.theme ?? 'paper') === 'dark';

  const handleSave = () => {
    stopSpeaking();
    playSoundEffect('click');
    onUpdateSettings(local);
    onClose();
  };

  const handleClose = () => {
    stopSpeaking();
    onClose();
  };

  // Play voice sample with the fixed phrase: "Корабль, вокзал, пассажир, коллекция, иллюстрация."
  const handlePlaySample = async (voiceUri: string, e?: React.MouseEvent) => {
    e?.stopPropagation();

    if (playingVoiceUri === voiceUri) {
      stopSpeaking();
      setPlayingVoiceUri(null);
      return;
    }

    stopSpeaking();
    setPlayingVoiceUri(voiceUri);

    try {
      await speakWordWeb(FIXED_SAMPLE_PHRASE, local.speechRate ?? 0.9, voiceUri || undefined);
    } catch (err) {
      console.error('Speech error:', err);
    } finally {
      setPlayingVoiceUri(null);
    }
  };

  // Export full app state: all cookies, cards, and settings to JSON file
  const handleExport = () => {
    playSoundEffect('click');
    const data = exportAllData();
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `slovarnye-slova-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setExportMessage('Файл с куками и прогрессом успешно сохранён!');
    setTimeout(() => setExportMessage(null), 4000);
  };

  // Import JSON file and restore all cookies & localStorage
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        const success = importAllData(parsed);
        if (success) {
          playSoundEffect('success');
          setImportMessage({
            type: 'success',
            text: 'Прогресс и куки успешно импортированы! Перезагрузка данных...',
          });
          setTimeout(() => {
            if (onImportSuccess) {
              onImportSuccess();
            } else {
              window.location.reload();
            }
          }, 1200);
        } else {
          setImportMessage({
            type: 'error',
            text: 'Не удалось импортировать данные. Проверьте формат файла.',
          });
        }
      } catch (err) {
        setImportMessage({
          type: 'error',
          text: 'Ошибка чтения JSON-файла. Некорректный формат.',
        });
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div
      id="settings-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
    >
      <div
        id="settings-modal-card"
        className={`w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors border ${
          isDark
            ? 'bg-neutral-900 border-neutral-800 text-neutral-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b transition-colors ${
            isDark
              ? 'bg-neutral-950/70 border-neutral-800'
              : 'bg-slate-50 border-slate-100'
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
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Настройки FSRS и темы</h2>
              <p
                className={`text-xs ${
                  isDark ? 'text-neutral-400' : 'text-slate-500'
                }`}
              >
                Оформление, параметры интервалов FSRS, резервное копирование и голоса
              </p>
            </div>
          </div>

          <button
            id="close-settings-modal-btn"
            type="button"
            onClick={handleClose}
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
        <div className="p-6 overflow-y-auto flex flex-col gap-6 text-xs">
          {/* Section 1: Visual Theme (Light / Dark) */}
          <div className="flex flex-col gap-2.5">
            <h3
              className={`font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider ${
                isDark ? 'text-indigo-400' : 'text-indigo-900'
              }`}
            >
              {isDark ? (
                <Moon className="w-3.5 h-3.5 text-indigo-400" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-indigo-600" />
              )}
              <span>Тема оформления</span>
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                id="theme-light-btn"
                type="button"
                onClick={() => setLocal({ ...local, theme: 'paper' })}
                className={`p-3 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  !isDark
                    ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 font-bold shadow-xs'
                    : 'border-neutral-800 bg-neutral-800/60 text-neutral-300 hover:bg-neutral-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-amber-500 shadow-2xs">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold">Светлая тема</span>
                    <span className="text-[10px] opacity-70">Бумажный светлый стиль</span>
                  </div>
                </div>
                {!isDark && <Check className="w-4 h-4 text-indigo-600" />}
              </button>

              <button
                id="theme-dark-btn"
                type="button"
                onClick={() => setLocal({ ...local, theme: 'dark' })}
                className={`p-3 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  isDark
                    ? 'border-indigo-500 bg-neutral-800 text-white font-bold shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-neutral-950 border border-neutral-700 flex items-center justify-center text-indigo-400 shadow-2xs">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold">Чёрная тема</span>
                    <span className="text-[10px] opacity-70">Глубокий тёмный режим</span>
                  </div>
                </div>
                {isDark && <Check className="w-4 h-4 text-indigo-400" />}
              </button>
            </div>
          </div>

          {/* Section 2: General Audio & Playback Options (Speech Rate, Autoplay, SFX) */}
          <div className="flex flex-col gap-3 pt-2 border-t border-slate-100 dark:border-neutral-800">
            <h3
              className={`font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider ${
                isDark ? 'text-indigo-400' : 'text-indigo-900'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
              <span>Звук и скорость озвучки</span>
            </h3>

            {/* Speech Rate Slider */}
            <div
              className={`flex flex-col gap-1.5 p-3 rounded-2xl border ${
                isDark
                  ? 'bg-neutral-800/80 border-neutral-700/80'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="font-semibold">Скорость произношения:</label>
                <span className="font-mono font-bold text-indigo-500">{local.speechRate}x</span>
              </div>
              <input
                id="setting-speech-rate"
                type="range"
                min="0.7"
                max="1.2"
                step="0.05"
                value={local.speechRate}
                onChange={(e) => setLocal({ ...local, speechRate: parseFloat(e.target.value) })}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <div
                className={`flex justify-between text-[10px] ${
                  isDark ? 'text-neutral-400' : 'text-slate-400'
                }`}
              >
                <span>0.7x (Медленно)</span>
                <span>0.9x (Оптимально)</span>
                <span>1.2x (Быстро)</span>
              </div>
            </div>

            {/* Auto-play and Sound effects toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer ${
                  isDark
                    ? 'bg-neutral-800/80 border-neutral-700/80'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="font-semibold text-[11px] pr-2">
                  Автоозвучка при открытии
                </span>
                <input
                  id="setting-autoplay-audio"
                  type="checkbox"
                  checked={local.autoPlayAudio}
                  onChange={(e) => setLocal({ ...local, autoPlayAudio: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded-md focus:ring-indigo-500 accent-indigo-600 cursor-pointer shrink-0"
                />
              </label>

              <label
                className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer ${
                  isDark
                    ? 'bg-neutral-800/80 border-neutral-700/80'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="font-semibold text-[11px] pr-2">
                  Звуковые эффекты (клик/победа)
                </span>
                <input
                  id="setting-sound-effects"
                  type="checkbox"
                  checked={local.soundEffects}
                  onChange={(e) => setLocal({ ...local, soundEffects: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded-md focus:ring-indigo-500 accent-indigo-600 cursor-pointer shrink-0"
                />
              </label>
            </div>
          </div>

          {/* Section 3: FSRS Spaced Repetition Settings */}
          <div className="flex flex-col gap-3 pt-2 border-t border-slate-100 dark:border-neutral-800">
            <h3
              className={`font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider ${
                isDark ? 'text-indigo-400' : 'text-indigo-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-500" />
              <span>Алгоритм повторений FSRS</span>
            </h3>

            {/* Desired Retention Target */}
            <div
              className={`flex flex-col gap-1.5 p-3.5 rounded-2xl border ${
                isDark
                  ? 'bg-neutral-800/80 border-neutral-700/80'
                  : 'bg-indigo-50/60 border-indigo-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="font-bold flex items-center gap-1">
                  <Target className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Целевая удерживаемость (Retention):</span>
                </label>
                <span className="font-mono font-extrabold text-indigo-500">
                  {Math.round((local.desiredRetention ?? 0.9) * 100)}%
                </span>
              </div>
              <p
                className={`text-[11px] leading-snug ${
                  isDark ? 'text-neutral-400' : 'text-slate-500'
                }`}
              >
                Вероятность успешного вспоминания слова к моменту повторения (в FSRS стандарт 90%).
              </p>
              <div className="grid grid-cols-3 gap-2 mt-1">
                {[
                  { val: 0.85, label: '85% (Реже повторы)' },
                  { val: 0.9, label: '90% (Баланс FSRS)' },
                  { val: 0.95, label: '95% (Макс. память)' },
                ].map(({ val, label }) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setLocal({ ...local, desiredRetention: val })}
                    className={`py-2 px-1.5 rounded-xl border text-[11px] font-bold text-center transition-all cursor-pointer ${
                      Math.abs((local.desiredRetention ?? 0.9) - val) < 0.01
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : isDark
                        ? 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-800'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Fuzz Factor */}
            <label
              className={`flex items-start justify-between p-3.5 rounded-2xl border cursor-pointer ${
                isDark
                  ? 'bg-neutral-800/80 border-neutral-700/80'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-col gap-0.5 pr-2">
                <span className="font-bold flex items-center gap-1">
                  <Shuffle className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Борьба с «эффектом толпы» (Fuzz Factor)</span>
                </span>
                <span
                  className={`text-[10px] leading-tight ${
                    isDark ? 'text-neutral-400' : 'text-slate-500'
                  }`}
                >
                  Случайный разброс интервалов (±5-10%), чтобы карточки не выпадали разом в один день.
                </span>
              </div>
              <input
                id="setting-enable-fuzz"
                type="checkbox"
                checked={local.enableFuzz ?? true}
                onChange={(e) => setLocal({ ...local, enableFuzz: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded-md focus:ring-indigo-500 accent-indigo-600 cursor-pointer mt-0.5"
              />
            </label>

            {/* Daily New Words */}
            <div
              className={`flex flex-col gap-1 p-3 rounded-2xl border ${
                isDark
                  ? 'bg-neutral-800/80 border-neutral-700/80'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="font-semibold">Новых слов в день:</label>
                <span className="text-[10px] text-indigo-400 font-medium">
                  Повторения назначаются FSRS автоматически
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <input
                  id="setting-new-cards-per-day"
                  type="number"
                  min="1"
                  max="100"
                  value={local.newCardsPerDay ?? 30}
                  onChange={(e) =>
                    setLocal({
                      ...local,
                      newCardsPerDay: Math.max(1, parseInt(e.target.value) || 1),
                    })
                  }
                  className={`w-20 py-1.5 px-2.5 border rounded-xl font-bold text-center ${
                    isDark
                      ? 'bg-neutral-900 border-neutral-700 text-white'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                />
                <div className="flex items-center gap-1 flex-1">
                  {[10, 20, 30, 50].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setLocal({ ...local, newCardsPerDay: num })}
                      className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        local.newCardsPerDay === num
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : isDark
                          ? 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-750'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* SRS Mode */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLocal({ ...local, srsMode: 'fsrs' })}
                className={`py-2 px-3 rounded-xl border text-left flex flex-col gap-0.5 transition-all cursor-pointer ${
                  (local.srsMode ?? 'fsrs') === 'fsrs'
                    ? isDark
                      ? 'border-indigo-500 bg-indigo-950/40 text-indigo-300 font-bold shadow-xs'
                      : 'border-indigo-600 bg-indigo-50 text-indigo-900 font-bold shadow-xs'
                    : isDark
                    ? 'border-neutral-800 hover:bg-neutral-800 text-neutral-400'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <span className="text-xs font-semibold">Стандартный FSRS</span>
                <span className="text-[10px] opacity-75">Автоматический расчёт стабильности памяти</span>
              </button>

              <button
                type="button"
                onClick={() => setLocal({ ...local, srsMode: 'drill' })}
                className={`py-2 px-3 rounded-xl border text-left flex flex-col gap-0.5 transition-all cursor-pointer ${
                  local.srsMode === 'drill'
                    ? isDark
                      ? 'border-indigo-500 bg-indigo-950/40 text-indigo-300 font-bold shadow-xs'
                      : 'border-indigo-600 bg-indigo-50 text-indigo-900 font-bold shadow-xs'
                    : isDark
                    ? 'border-neutral-800 hover:bg-neutral-800 text-neutral-400'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <span className="text-xs font-semibold">Интенсивный тренажёр</span>
                <span className="text-[10px] opacity-75">Повторять ошибки в конце сессии</span>
              </button>
            </div>
          </div>

          {/* Section 4: Export & Import (All Cookies / Progress) */}
          <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-100 dark:border-neutral-800">
            <h3
              className={`font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider ${
                isDark ? 'text-indigo-400' : 'text-indigo-900'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 text-indigo-500" />
              <span>Экспорт и перенос прогресса (Все куки)</span>
            </h3>

            <p
              className={`text-[11px] leading-relaxed ${
                isDark ? 'text-neutral-400' : 'text-slate-500'
              }`}
            >
              Выгрузите все данные (куки, интервалы FSRS, историю повторений и настройки) в файл, чтобы перенести их на телефон или другой компьютер.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                id="export-data-btn"
                type="button"
                onClick={handleExport}
                className={`py-2.5 px-3 rounded-2xl border font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isDark
                    ? 'bg-neutral-800 hover:bg-neutral-700 border-neutral-700 text-neutral-100 hover:border-indigo-500'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800 hover:border-indigo-400'
                }`}
              >
                <Download className="w-4 h-4 text-indigo-500" />
                <span>Экспорт данных</span>
              </button>

              <button
                id="import-data-btn"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`py-2.5 px-3 rounded-2xl border font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isDark
                    ? 'bg-neutral-800 hover:bg-neutral-700 border-neutral-700 text-neutral-100 hover:border-indigo-500'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800 hover:border-indigo-400'
                }`}
              >
                <Upload className="w-4 h-4 text-emerald-500" />
                <span>Импорт из файла</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelect}
              className="hidden"
            />

            {exportMessage && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-medium animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{exportMessage}</span>
              </div>
            )}

            {importMessage && (
              <div
                className={`flex items-center gap-2 p-2.5 rounded-xl text-[11px] font-medium animate-in fade-in border ${
                  importMessage.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                }`}
              >
                {importMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{importMessage.text}</span>
              </div>
            )}
          </div>

          {/* Section 5: Voice Selection & Samsung TTS Engine */}
          <div className="flex flex-col gap-3 pt-2 border-t border-slate-100 dark:border-neutral-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className={`font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider ${
                  isDark ? 'text-indigo-400' : 'text-indigo-900'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                <span>Голос озвучки и Samsung TTS</span>
              </h3>

              <div className="flex items-center gap-1.5">
                {webVoices.some(isSamsungVoice) && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center gap-1">
                    <Smartphone className="w-3 h-3" />
                    <span>Samsung TTS найден</span>
                  </span>
                )}
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${
                    isDark ? 'bg-neutral-800 text-neutral-400' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Голосов: {webVoices.length || 'Системный'}
                </span>
              </div>
            </div>

            <p
              className={`text-[11px] leading-relaxed ${
                isDark ? 'text-neutral-400' : 'text-slate-500'
              }`}
            >
              Кликните на карточку для выбора голоса. Кнопка «Сэмпл» озвучивает тестовую фразу: <span className="font-semibold text-indigo-500">«{FIXED_SAMPLE_PHRASE}»</span>
            </p>

            {/* Samsung Galaxy voice engine helper info */}
            <div
              className={`p-3 rounded-2xl border text-xs flex flex-col gap-2 ${
                isDark
                  ? 'bg-blue-950/20 border-blue-900/40 text-blue-300'
                  : 'bg-blue-50/80 border-blue-200/80 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                <Smartphone className="w-4 h-4 text-blue-500 shrink-0" />
                <span>Поддержка голосового движка Samsung TTS (Galaxy)</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                На смартфонах и планшетах Samsung Galaxy приложение напрямую использует установленные голосовые модели Samsung (включая естественные оффлайн-голоса).
              </p>
              <div className="text-[10px] opacity-80 pt-1 border-t border-blue-500/20">
                <span className="font-semibold">Как включить голос Samsung в Android:</span> Настройки → Общие настройки → Язык и ввод / Преобразование текста в речь → Предпочитаемый модуль: «Модуль Samsung (Samsung TTS)» → Шестеренка → Установить голосовые данные → Русский.
              </div>
            </div>

            {/* Voice Cards with Fixed Sample phrase */}
            <div className="flex flex-col gap-2">
              {/* Automatic default choice */}
              <div
                onClick={() => setLocal({ ...local, selectedWebVoice: '' })}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  !local.selectedWebVoice
                    ? isDark
                      ? 'border-indigo-500 bg-indigo-950/40 text-white ring-2 ring-indigo-500/20'
                      : 'border-indigo-600 bg-indigo-50/90 text-indigo-950 ring-2 ring-indigo-500/15'
                    : isDark
                    ? 'border-neutral-800 bg-neutral-850 hover:bg-neutral-800 text-neutral-300'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      !local.selectedWebVoice
                        ? 'border-indigo-500 bg-indigo-600'
                        : isDark
                        ? 'border-neutral-600'
                        : 'border-slate-300'
                    }`}
                  >
                    {!local.selectedWebVoice && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs truncate">Автовыбор системы (с приоритетом Samsung / Natural)</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-500/20 text-indigo-400">
                        Рекомендуется
                      </span>
                    </div>
                    <span className="text-[10px] opacity-75 block truncate">
                      Автоматически выбирает Samsung TTS на Galaxy или качественный русский голос браузера
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => handlePlaySample('', e)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-xs ${
                    playingVoiceUri === ''
                      ? 'bg-rose-500 text-white animate-pulse'
                      : isDark
                      ? 'bg-neutral-750 hover:bg-indigo-600 text-neutral-100 hover:text-white border border-neutral-650'
                      : 'bg-white hover:bg-indigo-600 text-slate-800 hover:text-white border border-slate-200'
                  }`}
                  title="Прослушать сэмпл автовыбора"
                >
                  {playingVoiceUri === '' ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Стоп</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Сэмпл</span>
                    </>
                  )}
                </button>
              </div>

              {/* Specific browser Russian / Samsung voices */}
              {webVoices.map((v) => {
                const isSelected = local.selectedWebVoice === v.voiceURI;
                const isPlaying = playingVoiceUri === v.voiceURI;
                const isSamsung = isSamsungVoice(v);
                const engineInfo = getVoiceEngineInfo(v);

                return (
                  <div
                    key={v.voiceURI}
                    onClick={() => setLocal({ ...local, selectedWebVoice: v.voiceURI })}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isSelected
                        ? isDark
                          ? 'border-indigo-500 bg-indigo-950/40 text-white ring-2 ring-indigo-500/20'
                          : 'border-indigo-600 bg-indigo-50/90 text-indigo-950 ring-2 ring-indigo-500/15'
                        : isSamsung
                        ? isDark
                          ? 'border-blue-900/60 bg-blue-950/20 hover:bg-blue-950/35 text-neutral-200'
                          : 'border-blue-200 bg-blue-50/50 hover:bg-blue-50 text-slate-800'
                        : isDark
                        ? 'border-neutral-800 bg-neutral-850 hover:bg-neutral-800 text-neutral-300'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <div
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-600'
                            : isDark
                            ? 'border-neutral-600'
                            : 'border-slate-300'
                        }`}
                      >
                        {isSelected && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs truncate">{v.name}</span>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${engineInfo.badgeColor}`}>
                            {engineInfo.label}
                          </span>
                        </div>
                        <span className="text-[10px] opacity-70 block truncate">
                          Язык: {v.lang} {v.localService ? '• Оффлайн-модель' : '• Сетевой движок'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handlePlaySample(v.voiceURI, e)}
                      className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-xs ${
                        isPlaying
                          ? 'bg-rose-500 text-white animate-pulse'
                          : isDark
                          ? 'bg-neutral-750 hover:bg-indigo-600 text-neutral-100 hover:text-white border border-neutral-650'
                          : 'bg-white hover:bg-indigo-600 text-slate-800 hover:text-white border border-slate-200'
                      }`}
                      title={`Прослушать голос «${v.name}»`}
                    >
                      {isPlaying ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Стоп</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Сэмпл</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reset progress dangerous button (Bottom of settings) */}
          <div
            className={`pt-3 border-t flex items-center justify-between ${
              isDark ? 'border-neutral-800' : 'border-slate-100'
            }`}
          >
            <div>
              <span className="font-semibold text-rose-500 block">Сбросить прогресс</span>
              <span
                className={`text-[10px] ${
                  isDark ? 'text-neutral-500' : 'text-slate-400'
                }`}
              >
                Очистит историю интервальных повторений FSRS
              </span>
            </div>
            <button
              id="reset-progress-btn"
              type="button"
              onClick={() => {
                if (window.confirm('Вы действительно хотите сбросить весь прогресс изучения?')) {
                  onResetProgress();
                }
              }}
              className={`flex items-center gap-1 py-1.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'border-rose-900/60 text-rose-400 bg-rose-950/30 hover:bg-rose-950/60'
                  : 'border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Сбросить</span>
            </button>
          </div>
        </div>

        {/* Footer actions */}
        <div
          className={`px-6 py-4 border-t flex items-center justify-end gap-2 ${
            isDark
              ? 'bg-neutral-950/70 border-neutral-800'
              : 'bg-slate-50 border-slate-100'
          }`}
        >
          <button
            id="cancel-settings-btn"
            type="button"
            onClick={handleClose}
            className={`py-2.5 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              isDark
                ? 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Отмена
          </button>
          <button
            id="save-settings-btn"
            type="button"
            onClick={handleSave}
            className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-md shadow-indigo-500/20 flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Сохранить настройки</span>
          </button>
        </div>
      </div>
    </div>
  );
};

