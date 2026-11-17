"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { setTheme as saveTheme } from "@/app/actions/theme";
import type { Theme } from "@/lib/theme";

type ThemeContextValue = {
  theme: Theme;
  changeTheme: (next: Theme) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: Theme;
  children: ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  const changeTheme = useCallback(
    async (next: Theme) => {
      const previous = theme;
      setThemeState(next);
      document.documentElement.dataset.theme = next;

      const result = await saveTheme(next);
      if (!result.ok) {
        setThemeState(previous);
        document.documentElement.dataset.theme = previous;
      }
    },
    [theme],
  );

  return (
    <ThemeContext.Provider value={{ theme, changeTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}