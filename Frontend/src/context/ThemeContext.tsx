import React, { useLayoutEffect, useState } from "react";
import { ThemeContext, type ThemeMode } from "./theme";

const STORAGE_KEY = "cheiron-theme";

function getInitialTheme(): ThemeMode {
    if (typeof window === "undefined") return "light";
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "dark" || stored === "light") return stored;
    } catch {
        // Ignore storage access errors
    }
    return "light";
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);

    useLayoutEffect(() => {
        document.documentElement.setAttribute("data-theme", theme);
        try {
            window.localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            // Ignore storage write errors
        }
    }, [theme]);

    const applyTheme = (next: ThemeMode) => {
        document.documentElement.setAttribute("data-theme", next);
        try {
            window.localStorage.setItem(STORAGE_KEY, next);
        } catch {
            // Ignore storage write errors
        }
        setThemeState(next);
    };

    const toggleTheme = () => {
        const next: ThemeMode = theme === "light" ? "dark" : "light";
        applyTheme(next);
    };

    const setTheme = (mode: ThemeMode) => {
        applyTheme(mode);
    };

    return (
        <ThemeContext.Provider
            value={{
                theme,
                isDark: theme === "dark",
                toggleTheme,
                setTheme,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
};
