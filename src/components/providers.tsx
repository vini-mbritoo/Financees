"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

interface PrivacyContextValue {
  hidden: boolean;
  toggleHidden: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

const PrivacyContext = createContext<PrivacyContextValue>({
  hidden: false,
  toggleHidden: () => {},
});

export function AppProviders({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("financees_theme") as Theme | null;
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.setAttribute("data-theme", savedTheme);
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
    }
    const savedPrivacy = window.localStorage.getItem("financees_privacy");
    if (savedPrivacy === "1") setHidden(true);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      window.localStorage.setItem("financees_theme", next);
      return next;
    });
  };

  const toggleHidden = () => {
    setHidden((prev) => {
      const next = !prev;
      window.localStorage.setItem("financees_privacy", next ? "1" : "0");
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <PrivacyContext.Provider value={{ hidden, toggleHidden }}>
        {children}
      </PrivacyContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function usePrivacy() {
  return useContext(PrivacyContext);
}
