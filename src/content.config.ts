import { defineCollection, z } from 'astro:content';

const articles = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    searchTitle: z.string().trim().min(1).optional(),
    description: z.string().optional(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    category: z.enum(['insights', 'research', 'events']).default('insights'),
    series: z.string().optional(),
    seriesOrder: z.number().optional(),
    tags: z.array(z.string()).optional(),
    draft: z.boolean().default(false),
    locale: z.enum(['zh', 'en']).default('zh'),
    articleSlug: z.string().optional(),
    image: z.string().optional(),
    imageAlt: z.string().optional(),
  }),
});

export const collections = { articles };
