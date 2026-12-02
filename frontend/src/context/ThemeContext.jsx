import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'justiq_theme';
const VALID_THEMES = ['light', 'dark', 'system'];

function getSystemTheme()
{
  if (typeof window !== 'undefined' && window.matchMedia)
  {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function getStoredTheme()
{
  if (typeof window === 'undefined')
  {
    return 'system';
  }
  try
  {
    const saved = localStorage.getItem(STORAGE_KEY);
    return VALID_THEMES.includes(saved) ? saved : 'system';
  }
  catch
  {
    return 'system';
  }
}

function applyThemeToDocument(resolved)
{
  if (typeof document === 'undefined')
  {
    return;
  }
  const root = document.documentElement;
  if (resolved === 'dark')
  {
    root.classList.add('dark');
  }
  else
  {
    root.classList.remove('dark');
  }
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children })
{
  const [theme, setThemeState] = useState(() => getStoredTheme());
  const [systemTheme, setSystemTheme] = useState(() => getSystemTheme());

  const resolvedTheme = theme === 'system' ? systemTheme : theme;

  // Apply resolved theme class to <html> whenever it changes
  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  // Listen for OS theme changes when System preference is selected
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia)
    {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Sync across browser tabs
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEY)
      {
        setThemeState(VALID_THEMES.includes(e.newValue) ? e.newValue : 'system');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((nextTheme) => {
    const valid = VALID_THEMES.includes(nextTheme) ? nextTheme : 'system';
    setThemeState(valid);
    try
    {
      localStorage.setItem(STORAGE_KEY, valid);
    }
    catch
    {
      // Ignore storage quota or private-mode errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme()
{
  const context = useContext(ThemeContext);
  if (!context)
  {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
