import { createContext, useContext, useState, type ReactNode } from "react";

interface Settings {
  showAsPercent: boolean;
  setShowAsPercent: (v: boolean) => void;
}

const SettingsContext = createContext<Settings>({
  showAsPercent: false,
  setShowAsPercent: () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [showAsPercent, setShowAsPercentState] = useState(
    () => localStorage.getItem("cardwise-show-percent") === "true"
  );

  const setShowAsPercent = (v: boolean) => {
    setShowAsPercentState(v);
    localStorage.setItem("cardwise-show-percent", String(v));
  };

  return (
    <SettingsContext.Provider value={{ showAsPercent, setShowAsPercent }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);
