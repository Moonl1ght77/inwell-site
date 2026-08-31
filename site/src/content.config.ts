import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const blog = defineCollection({
  // generateId 保留文件名里的点：译文命名是 <slug>.zh.md / <slug>.bn.md，
  // 默认的 slug 化会把点吃掉（how-to-read-gsm.zh → how-to-read-gsmzh），
  // 结果译文各自开出一条路由，/blog/how-to-read-gsmzh 这种 URL 就冒出来了（2026-08-31）。
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/blog',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    excerpt: z.string(),
    spine: z.string().optional(),
    cover: z.string().optional(),
  }),
});

export const collections = { blog };
