import { CharDiffItem } from '../types';

export function normalizeRussian(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/ё/g, 'е')
    .replace(/[^а-я\-]/g, '');
}

export function areRussianCharsEqual(c1?: string, c2?: string): boolean {
  if (!c1 || !c2) return false;
  const n1 = c1.toLowerCase() === 'ё' ? 'е' : c1.toLowerCase();
  const n2 = c2.toLowerCase() === 'ё' ? 'е' : c2.toLowerCase();
  return n1 === n2;
}

export function isRussianSpellingCorrect(userInput: string, expectedWord: string): boolean {
  const normInput = normalizeRussian(userInput);
  const normExpected = normalizeRussian(expectedWord);
  return normInput.length > 0 && normInput === normExpected;
}

export function calculateCharDiff(userInput: string, expectedWord: string): CharDiffItem[] {
  const inputChars = userInput.toLowerCase().trim().replace(/[^а-яё\-]/g, '').split('');
  const expectedChars = expectedWord.toLowerCase().trim().replace(/[^а-яё\-]/g, '').split('');

  // If normalized words are identical (treating 'е' and 'ё' as identical)
  if (isRussianSpellingCorrect(userInput, expectedWord)) {
    return inputChars.map((char, index) => ({
      char,
      expectedChar: expectedChars[index] || char,
      status: 'correct',
    }));
  }

  // Levenshtein distance matrix computation with 'е' === 'ё' equivalence
  const n = inputChars.length;
  const m = expectedChars.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));

  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (areRussianCharsEqual(inputChars[i - 1], expectedChars[j - 1])) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(
          dp[i - 1][j - 1], // substitution / wrong
          dp[i - 1][j],     // extra in userInput
          dp[i][j - 1]      // missing from userInput
        );
      }
    }
  }

  // Backtrack to build diff
  const result: CharDiffItem[] = [];
  let i = n;
  let j = m;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && areRussianCharsEqual(inputChars[i - 1], expectedChars[j - 1])) {
      result.unshift({
        char: inputChars[i - 1],
        expectedChar: expectedChars[j - 1],
        status: 'correct',
      });
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      result.unshift({
        char: inputChars[i - 1],
        expectedChar: expectedChars[j - 1],
        status: 'wrong',
      });
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      result.unshift({
        char: inputChars[i - 1],
        status: 'extra',
      });
      i--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      result.unshift({
        char: `(${expectedChars[j - 1]})`,
        expectedChar: expectedChars[j - 1],
        status: 'missing',
      });
      j--;
    } else {
      break;
    }
  }

  return result;
}
