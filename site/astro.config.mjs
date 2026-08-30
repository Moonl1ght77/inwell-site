// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // canonical/hreflang/og:url 需要绝对地址才能生成；部署时把这里换成真实域名。
  site: 'https://inwelltex.com',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'zh', 'bn'],
    routing: { prefixDefaultLocale: false },
  },
});
