import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { I18N_STORAGE_KEY, TRANSLATIONS } from "../constants/i18n";
import { LanguageEnum } from "../types/i18n";
import { ServiceStatusEnum } from "../types/service";

interface I18nContextValue {
  language: LanguageEnum;
  setLanguage: (language: LanguageEnum) => void;
  t: typeof TRANSLATIONS[LanguageEnum.ZhCn];
  getStatusLabel: (status: ServiceStatusEnum) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStoredLanguage() {
  if (typeof window === "undefined") {
    return LanguageEnum.ZhCn;
  }
  const stored = window.localStorage.getItem(I18N_STORAGE_KEY);
  return stored === LanguageEnum.EnUs ? LanguageEnum.EnUs : LanguageEnum.ZhCn;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageEnum>(readStoredLanguage);

  const value = useMemo<I18nContextValue>(() => {
    const t = TRANSLATIONS[language];
    const getStatusLabel = (status: ServiceStatusEnum) => {
      switch (status) {
        case ServiceStatusEnum.Running:
          return t.statusRunning;
        case ServiceStatusEnum.Error:
          return t.statusError;
        case ServiceStatusEnum.Stopped:
          return t.statusStopped;
        default:
          return t.statusNotStarted;
      }
    };

    return {
      language,
      setLanguage: (nextLanguage) => {
        setLanguageState(nextLanguage);
        window.localStorage.setItem(I18N_STORAGE_KEY, nextLanguage);
      },
      t,
      getStatusLabel
    };
  }, [language]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return context;
}
