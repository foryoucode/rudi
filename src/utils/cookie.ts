/**
 * Helper utilities for working with browser cookies and full data export/import
 */

export function setCookie(name: string, value: string, days: number = 365): void {
  try {
    if (typeof document === 'undefined') return;
    const date = new Date();
    date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
    const expires = '; expires=' + date.toUTCString();
    // Encode value safely
    const encodedValue = encodeURIComponent(value);
    document.cookie = `${name}=${encodedValue}${expires}; path=/; SameSite=Lax`;
  } catch (e) {
    console.warn('Failed to set cookie', e);
  }
}

export function getCookie(name: string): string | null {
  try {
    if (typeof document === 'undefined') return null;
    const nameEQ = name + '=';
    const ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i];
      while (c.charAt(0) === ' ') c = c.substring(1, c.length);
      if (c.indexOf(nameEQ) === 0) {
        return decodeURIComponent(c.substring(nameEQ.length, c.length));
      }
    }
    return null;
  } catch (e) {
    console.warn('Failed to get cookie', e);
    return null;
  }
}

export function getAllCookies(): Record<string, string> {
  const cookies: Record<string, string> = {};
  try {
    if (typeof document === 'undefined') return cookies;
    const ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i];
      while (c.charAt(0) === ' ') c = c.substring(1, c.length);
      const eqIdx = c.indexOf('=');
      if (eqIdx > 0) {
        const name = c.substring(0, eqIdx);
        const value = decodeURIComponent(c.substring(eqIdx + 1));
        cookies[name] = value;
      }
    }
  } catch (e) {
    console.warn('Failed to get all cookies', e);
  }
  return cookies;
}

export function deleteCookie(name: string): void {
  try {
    if (typeof document === 'undefined') return;
    document.cookie = `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax`;
  } catch (e) {
    console.warn('Failed to delete cookie', e);
  }
}

/**
 * Export full application state (all cookies and localStorage) to a downloadable JSON file
 */
export function exportAllData(): {
  version: string;
  timestamp: string;
  cookies: Record<string, string>;
  localStorage: Record<string, string>;
} {
  const cookies = getAllCookies();
  const storage: Record<string, string> = {};

  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          storage[key] = localStorage.getItem(key) || '';
        }
      }
    }
  } catch (e) {
    console.warn('Failed to read localStorage for export', e);
  }

  return {
    version: '4.0-fsrs',
    timestamp: new Date().toISOString(),
    cookies,
    localStorage: storage,
  };
}

/**
 * Import state from a JSON object and write into both Cookies and LocalStorage
 */
export function importAllData(data: {
  cookies?: Record<string, string>;
  localStorage?: Record<string, string>;
}): boolean {
  try {
    if (data.cookies) {
      for (const [name, value] of Object.entries(data.cookies)) {
        setCookie(name, value, 365);
      }
    }

    if (data.localStorage && typeof localStorage !== 'undefined') {
      for (const [key, val] of Object.entries(data.localStorage)) {
        localStorage.setItem(key, val);
      }
    }
    return true;
  } catch (e) {
    console.error('Failed to import data', e);
    return false;
  }
}
