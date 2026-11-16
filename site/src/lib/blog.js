// 博客的多语言取文层。
//
// 约定：英文原文是 `<slug>.md`，译文是 `<slug>.<lang>.md`（zh/bn/fr/ru），
// 各语言共用同一个 URL slug（/blog/xxx、/zh/blog/xxx、/bn/blog/xxx）。
// 某语言缺译文就回落英文原文——宁可显示英文，也不要空页面。
//
// 2026-08-31 加：在此之前三语博客页渲染的都是同一份英文 md，
// /zh/blog/* 和 /bn/blog/* 共 8 个页面整页英文（语言体检查出）。
import { getCollection } from 'astro:content';
import { TRANSLATED, DATE_LOCALE } from '../i18n/locales.js';

// 从语言列表生成——写死的话新语言的 .fr.md 会被当成英文原文，多开一批路由
const LANG_SUFFIX = new RegExp(`\\.(${TRANSLATED.join('|')})$`);

/** 去掉语言后缀，得到 URL 用的 slug */
export const baseSlug = (id) => id.replace(LANG_SUFFIX, '');

/** 日期按各语言的习惯格式化 */
export const fmtDate = (d, lang, opts) =>
  d.toLocaleDateString(DATE_LOCALE[lang] || 'en-US', opts);

/** 某语言的全部文章，按日期倒序。缺译文的回落英文原文。 */
export async function postsFor(lang) {
  const all = await getCollection('blog');
  const originals = all.filter((p) => !LANG_SUFFIX.test(p.id));
  return originals
    .map((p) => (lang === 'en' ? p : all.find((q) => q.id === `${p.id}.${lang}`) || p))
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** 生成 getStaticPaths 用的 slug 列表（只按英文原文，译文不额外开路由） */
export async function blogPaths(lang) {
  const posts = await postsFor(lang);
  return posts.map((post) => ({ params: { slug: baseSlug(post.id) }, props: { post } }));
}
