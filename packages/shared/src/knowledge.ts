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

/** Files that can be uploaded now. The content is checked as well. */
export const UPLOAD_TYPES: Readonly<Record<string, SourceType>> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.xlsx': 'excel',
  '.csv': 'csv',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
  '.webp': 'image',
  '.txt': 'text',
};

export const SOURCE_STATUSES = ['processing', 'ready', 'failed'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const sourceSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  /** Set only for files that are meant to be public, such as product images. */
  fileUrl: z.string().nullable(),
  chunkCount: z.number().int(),
  status: z.enum(SOURCE_STATUSES),
  /** Can be set on a ready source too: a failed replace keeps the old content. */
  errorMessage: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type Source = z.infer<typeof sourceSchema>;

export const createTextSourceSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(200_000),
});
export type CreateTextSource = z.infer<typeof createTextSourceSchema>;

/** How many pages of one website are read. */
export const MAX_CRAWL_PAGES = 50;

export const createUrlSourceSchema = z.strictObject({
  /** People type "example.com", so the https:// is added for them. */
  url: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .transform((url) =>
      /^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `https://${url}`,
    )
    .pipe(
      z.url({
        protocol: /^https?$/,
        error: 'Enter a website address, such as example.com.',
      }),
    )
    .refine((url) => {
      const { username, password } = new URL(url);
      return !username && !password;
    }, 'The address must not contain a password.'),
  /** Follow the links to the other pages too. */
  wholeSite: z.boolean(),
});
export type CreateUrlSource = z.infer<typeof createUrlSourceSchema>;

export const chunkImageSchema = z.object({
  url: z.string().min(1),
  caption: z.string(),
});
export type ChunkImage = z.infer<typeof chunkImageSchema>;
