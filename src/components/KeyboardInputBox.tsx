import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Delete, Eraser, ShieldCheck, Keyboard as KeyboardIcon, ChevronDown, ChevronUp } from 'lucide-react';

interface KeyboardInputProps {
  wordLength?: number;
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  theme?: 'paper' | 'dark' | 'clean';
}

// QWERTY to Russian ЙЦУКЕН physical keyboard layout mapping
const QWERTY_TO_CYRILLIC: Record<string, string> = {
  'q': 'й', 'w': 'ц', 'e': 'у', 'r': 'к', 't': 'е', 'y': 'н', 'u': 'г',
  'i': 'ш', 'o': 'щ', 'p': 'з', '[': 'х', '{': 'х', ']': 'ъ', '}': 'ъ',
  'a': 'ф', 's': 'ы', 'd': 'в', 'f': 'а', 'g': 'п', 'h': 'р', 'j': 'о',
  'k': 'л', 'l': 'д', ';': 'ж', ':': 'ж', "'": 'э', '"': 'э',
  'z': 'я', 'x': 'ч', 'c': 'с', 'v': 'м', 'b': 'и', 'n': 'т', 'm': 'ь',
  ',': 'б', '<': 'б', '.': 'ю', '>': 'ю', '`': 'ё', '~': 'ё',
};

const VIRTUAL_KEYBOARD_ROWS = [
  ['й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х', 'ъ'],
  ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э', 'ё'],
  ['я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю', '-'],
];

export const KeyboardInputBox: React.FC<KeyboardInputProps> = ({
  value,
  onChange,
  onSubmit,
  disabled = false,
  theme = 'paper',
}) => {
  const isDark = theme === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [showVirtualKeyboard, setShowVirtualKeyboard] = useState(false);

  // Focus input automatically on mount or when enabled
  useEffect(() => {
    if (!disabled) {
      inputRef.current?.focus();
    }
  }, [disabled]);

  // Convert English QWERTY characters or clean Russian text
  const normalizeInput = useCallback((raw: string): string => {
    let result = '';
    for (const char of raw.toLowerCase()) {
      if (QWERTY_TO_CYRILLIC[char]) {
        result += QWERTY_TO_CYRILLIC[char];
      } else if (/[а-яё\-]/.test(char)) {
        result += char;
      }
    }
    return result;
  }, []);

  // Global window keydown listener so typing ALWAYS works seamlessly
  useEffect(() => {
    if (disabled) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is inside another input/textarea
      const target = e.target as HTMLElement;
      if (target && target !== inputRef.current && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (value.trim().length > 0) {
          onSubmit();
        }
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        if (value.length > 0) {
          onChange(value.slice(0, -1));
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onChange('');
        return;
      }

      // Single character key
      if (e.key.length === 1) {
        const lower = e.key.toLowerCase();
        const converted = QWERTY_TO_CYRILLIC[lower] || (/[а-яё\-]/.test(lower) ? lower : null);
        if (converted) {
          e.preventDefault();
          onChange(value + converted);
          inputRef.current?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [disabled, value, onChange, onSubmit]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cleaned = normalizeInput(raw);
    onChange(cleaned);
  };

  const handleContainerClick = () => {
    if (!disabled) {
      inputRef.current?.focus();
    }
  };

  const handleVirtualKeyPress = (char: string) => {
    if (disabled) return;
    onChange(value + char);
    inputRef.current?.focus();
  };

  const handleRemoveLastChar = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (value.length > 0) {
      onChange(value.slice(0, -1));
    }
    inputRef.current?.focus();
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onChange('');
    inputRef.current?.focus();
  };

  const letters = value.split('');
  // Dynamic growth: ONLY show typed letters + exactly ONE next pending empty box!
  // When 0 letters typed -> 1 empty box
  // When 1 letter typed -> 2 boxes (letter 1 + 1 empty box for letter 2)
  // When 2 letters typed -> 3 boxes (letter 1, letter 2 + 1 empty box for letter 3), etc.
  const displayTilesCount = letters.length + 1;

  return (
    <div
      id="keyboard-input-container"
      onClick={handleContainerClick}
      className="w-full flex flex-col items-center gap-3 select-none"
    >
      {/* Relative container holding both the real input overlay and visual tiles */}
      <div
        className={`relative w-full min-h-[96px] sm:min-h-[114px] flex items-center justify-center p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border-2 transition-all cursor-text overflow-hidden ${
          isFocused
            ? isDark
              ? 'border-indigo-500 bg-neutral-900/90 ring-4 ring-indigo-500/20'
              : 'border-indigo-500 bg-white ring-4 ring-indigo-500/15'
            : isDark
            ? 'bg-neutral-950/80 border-neutral-800'
            : 'bg-gradient-to-b from-slate-50/90 to-slate-100/80 border-slate-200'
        }`}
      >
        {/* Real Native Input Surface covering the whole container with T9/prediction disabled */}
        <input
          ref={inputRef}
          id="spelling-native-input"
          type="password"
          inputMode="text"
          autoComplete="new-password"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          name="quiz_word_token"
          data-lpignore="true"
          data-form-type="other"
          data-1p-ignore="true"
          data-bwignore="true"
          data-protonpass-ignore="true"
          aria-autocomplete="none"
          value={value}
          disabled={disabled}
          onChange={handleInputChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-text text-transparent bg-transparent border-0 outline-none select-none"
          aria-label="Ввод слова по буквам"
        />

        {/* Visual Letter Tiles - dynamically grows with each typed letter */}
        <div className="flex items-center justify-center flex-wrap gap-1 sm:gap-2.5 z-0 pointer-events-none">
          {Array.from({ length: displayTilesCount }).map((_, idx) => {
            const char = letters[idx];
            const isNextPending = idx === letters.length;

            return (
              <div key={idx} className="flex flex-col items-center gap-0.5 sm:gap-1">
                <div
                  className={`w-8 h-10 sm:w-12 sm:h-16 flex items-center justify-center font-mono font-bold text-lg sm:text-3xl rounded-lg sm:rounded-2xl transition-all ${
                    char
                      ? isDark
                        ? 'bg-neutral-900 border-2 border-indigo-500 text-white shadow-md'
                        : 'bg-white border-2 border-indigo-500 text-indigo-950 shadow-sm'
                      : isNextPending
                      ? isDark
                        ? 'bg-indigo-950/50 border-2 border-dashed border-indigo-400 text-indigo-400 animate-pulse ring-2 ring-indigo-500/30'
                        : 'bg-indigo-50/90 border-2 border-dashed border-indigo-400 text-indigo-400 animate-pulse ring-2 ring-indigo-200/60'
                      : isDark
                      ? 'bg-neutral-900/50 border-2 border-neutral-800 text-neutral-600'
                      : 'bg-white/60 border-2 border-slate-200 text-slate-300'
                  }`}
                >
                  {char ? (
                    <span className="animate-in zoom-in-75 duration-100">{char}</span>
                  ) : isNextPending ? (
                    <span className="w-1.5 sm:w-2 h-4 sm:h-7 bg-indigo-500 rounded-full animate-pulse opacity-80" />
                  ) : null}
                </div>
                <span
                  className={`text-[8px] sm:text-[10px] font-semibold font-mono ${
                    isDark ? 'text-neutral-500' : 'text-slate-400'
                  }`}
                >
                  {idx + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Info & Action Controls */}
      <div
        className={`w-full flex items-center justify-between text-xs px-1 flex-wrap gap-2 ${
          isDark ? 'text-neutral-400' : 'text-slate-500'
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`font-medium px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg border text-[11px] sm:text-xs ${
              isDark
                ? 'text-neutral-300 bg-neutral-900 border-neutral-800'
                : 'text-slate-700 bg-slate-100 border-slate-200'
            }`}
          >
            Введено букв:{' '}
            <strong className="text-indigo-500 font-mono">{value.length}</strong>
          </span>

          {value.length > 0 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleRemoveLastChar}
              className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg transition-colors text-[11px] sm:text-xs font-medium cursor-pointer ${
                isDark
                  ? 'text-neutral-300 hover:text-white bg-neutral-850 hover:bg-neutral-800 border border-neutral-750'
                  : 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200'
              }`}
              title="Стереть последнюю букву (Backspace)"
            >
              <Delete className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>Стереть</span>
            </button>
          )}

          {value.length > 1 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg transition-colors text-[11px] sm:text-xs font-medium cursor-pointer ${
                isDark
                  ? 'text-neutral-500 hover:text-rose-400 hover:bg-rose-950/30'
                  : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
              }`}
              title="Очистить всё поле"
            >
              <Eraser className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>Очистить</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Toggle Virtual On-screen Keyboard */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              setShowVirtualKeyboard((prev) => !prev);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium text-xs transition-colors cursor-pointer ${
              showVirtualKeyboard
                ? isDark
                  ? 'bg-indigo-950 border-indigo-800 text-indigo-300'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : isDark
                ? 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyboardIcon className="w-3.5 h-3.5" />
            <span>Клавиатура</span>
            {showVirtualKeyboard ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          <div
            className={`hidden sm:flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border font-medium ${
              isDark
                ? 'bg-emerald-950/40 text-emerald-300 border-emerald-900/60'
                : 'text-emerald-700 bg-emerald-50 border-emerald-200/60'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Без Т9</span>
          </div>
        </div>
      </div>

      {/* On-screen Russian Cyrillic Keyboard */}
      {showVirtualKeyboard && (
        <div
          id="virtual-keyboard-panel"
          className={`w-full p-2.5 sm:p-3 rounded-2xl border flex flex-col items-center gap-1.5 animate-in fade-in slide-in-from-top-2 duration-200 ${
            isDark
              ? 'bg-neutral-900/90 border-neutral-800'
              : 'bg-slate-100/90 border-slate-200'
          }`}
        >
          {VIRTUAL_KEYBOARD_ROWS.map((row, rowIdx) => (
            <div key={rowIdx} className="flex items-center justify-center gap-1 sm:gap-1.5 w-full flex-wrap">
              {row.map((char) => (
                <button
                  key={char}
                  type="button"
                  onClick={() => handleVirtualKeyPress(char)}
                  className={`h-9 sm:h-10 min-w-[26px] sm:min-w-[34px] px-1.5 rounded-lg sm:rounded-xl font-mono font-bold text-sm sm:text-base border shadow-xs active:scale-95 transition-all cursor-pointer ${
                    isDark
                      ? 'bg-neutral-800 border-neutral-750 hover:bg-indigo-600 hover:border-indigo-500 hover:text-white text-neutral-100'
                      : 'bg-white border-slate-200 hover:bg-indigo-600 hover:border-indigo-500 hover:text-white text-slate-800'
                  }`}
                >
                  {char}
                </button>
              ))}

              {/* Extra helper buttons on the last row */}
              {rowIdx === 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveLastChar()}
                  className={`h-9 sm:h-10 px-2 sm:px-3 rounded-lg sm:rounded-xl font-bold text-xs border shadow-xs active:scale-95 transition-all flex items-center gap-1 cursor-pointer ${
                    isDark
                      ? 'bg-neutral-800 border-neutral-750 text-rose-400 hover:bg-rose-950/40'
                      : 'bg-white border-slate-200 text-rose-600 hover:bg-rose-50'
                  }`}
                  title="Стереть (Backspace)"
                >
                  <Delete className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Стереть</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
