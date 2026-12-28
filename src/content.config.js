import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    // The one place a project's progress is written. Every page reads it from here.
    status: z.string(),
    short: z.string().optional(),
    year: z.string(),
    order: z.number().default(100),
    team: z.string().optional(),
    // Which part of the project to lead with on each version of the home page.
    angles: z.object({ robotics: z.string(), electrical: z.string(), embedded: z.string(), software: z.string() }).partial().default({}),
    scene: z.enum(['dume', 'koganeee', 'fc', 'clock', 'maglev', 'boxing', 'sumo', 'fluid', 'matrix', 'ball', 'bench', 'ardb']).optional(),
    band: z.string().default('#f1f2f3'),
    // A cut-out picture for the link at the bottom of the previous project.
    still: z.string().optional(),
    cover: z.string().optional(),
    coverAlt: z.string().default(''),
    video: z.string().optional(),
    videoAlt: z.string().default(''),
    links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
    facts: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    draft: z.boolean().default(false),
  }),
});

const devlog = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/devlog' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    project: reference('projects').optional(),
    kind: z.enum(['devlog', 'ship']).default('devlog'),
    hours: z.number().optional(),
    images: z.array(z.object({ src: z.string(), alt: z.string().default(''), caption: z.string().optional() })).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { projects, devlog };
