import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const getBrowserTheme = () => {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return "light";
  };

  const getInitialTheme = () => {
    try {
      if (localStorage.getItem("themeManual") === "1" && localStorage.getItem("theme")) {
        return localStorage.getItem("theme");
      }
    } catch {
      // Ignore storage errors
    }
    return getBrowserTheme();
  };

  const [theme, setThemeState] = useState(getInitialTheme);

  const setTheme = (nextTheme) => {
    const resolved = typeof nextTheme === "function" ? nextTheme(theme) : nextTheme;
    try {
      localStorage.setItem("theme", resolved);
      localStorage.setItem("themeManual", "1");
    } catch {
      // Ignore storage errors
    }
    setThemeState(resolved);
  };

  useEffect(() => {
    const root = window.document.documentElement;

    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  // Listen for browser/OS theme changes and obey them immediately
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e) => {
      try {
        localStorage.removeItem("themeManual");
        localStorage.removeItem("theme");
      } catch {
        // Ignore storage errors
      }
      setThemeState(e.matches ? "dark" : "light");
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
