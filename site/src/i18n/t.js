import en from './en.json';
import zh from './zh.json';
import bn from './bn.json';

const dict = { en, zh, bn };
export const t = (lang, key) => dict[lang]?.[key] ?? dict.en[key] ?? key;
export const localePath = (lang, path) => (lang === 'en' ? path : `/${lang}${path}`);
