import en from './en.json';
import zh from './zh.json';
import bn from './bn.json';
import fr from './fr.json';
import ru from './ru.json';

// 新语言的词条 json 要在这里注册，漏了会整站静默回落英文（lang-qa 的词条齐全检查兜底）
const dict = { en, zh, bn, fr, ru };
export const t = (lang, key) => dict[lang]?.[key] ?? dict.en[key] ?? key;
export const localePath = (lang, path) => (lang === 'en' ? path : `/${lang}${path}`);
