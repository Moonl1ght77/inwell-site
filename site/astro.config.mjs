// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { CODES, HREFLANG } from './src/i18n/locales.js';

// https://astro.build/config
export default defineConfig({
  // canonical/hreflang/og:url 需要绝对地址才能生成；部署时把这里换成真实域名。
  site: 'https://inwelltex.com',
  i18n: {
    defaultLocale: 'en',
    locales: CODES,
    routing: { prefixDefaultLocale: false },
  },
  // 官方 sitemap 集成：多语路由自动带 hreflang 互指，博客等动态路由也一并收录。
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'en', locales: HREFLANG },
    }),
  ],
});
