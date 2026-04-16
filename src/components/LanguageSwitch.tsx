import { Languages } from "lucide-react";
import { useI18n } from "../contexts/I18nContext";
import { LanguageEnum } from "../types/i18n";

function LanguageSwitch() {
  const { language, setLanguage } = useI18n();
  const nextLanguage = language === LanguageEnum.ZhCn ? LanguageEnum.EnUs : LanguageEnum.ZhCn;

  return (
    <button className="btn secondary" type="button" onClick={() => setLanguage(nextLanguage)}>
      <Languages size={14} />
      {language === LanguageEnum.ZhCn ? "EN" : "中文"}
    </button>
  );
}

export default LanguageSwitch;
