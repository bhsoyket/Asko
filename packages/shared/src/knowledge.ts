import { z } from 'zod';

export const SOURCE_TYPES = [
  'pdf',
  'docx',
  'excel',
  'csv',
  'image',
  'text',
  'url',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SOURCE_STATUSES = ['processing', 'ready', 'failed'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const chunkImageSchema = z.object({
  url: z.string().min(1),
  caption: z.string(),
});
export type ChunkImage = z.infer<typeof chunkImageSchema>;
