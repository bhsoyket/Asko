import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_BOT_ID, type Source, sourceSchema } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { clearDatabase, logIn } from '../../test/log-in.js';
import { FakeAi } from '../../test/fake-ai.js';
import { testEnv } from '../../test/test-env.js';
import { CrawlerService } from '../crawler/crawler.service.js';
import { PageError } from '../crawler/web-client.js';
import { createDb, type Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, knowledgeChunks, sources } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';
import { IngestionService } from '../ingestion/ingestion.service.js';

const url = `/api/bots/${DEFAULT_BOT_ID}/sources`;
const fixture = (name: string) =>
  readFileSync(resolve(import.meta.dirname, '../../test/fixtures', name));

const files = () => {
  const dir = join(testEnv.UPLOAD_DIR, 'bots', DEFAULT_BOT_ID, 'files');
  return existsSync(dir) ? readdirSync(dir) : [];
};

describe('sources API', () => {
  let app: NestExpressApplication;
  let db: Db;
  let ai: FakeAi;
  let owner: Awaited<ReturnType<typeof logIn>>;

  beforeEach(async () => {
    const setup = createDb(testEnv.DATABASE_URL);
    await clearDatabase(setup);
    await seedDefaultBot(setup);
    await setup.close();
    rmSync(testEnv.UPLOAD_DIR, { recursive: true, force: true });
    ai = new FakeAi();
    app = await createTestApp({ ai });
    db = app.get<Db>(DB);
    owner = await logIn(app);
  });

  afterEach(() => app.close());

  const api = () => owner;
  const idle = () => app.get(IngestionService).whenIdle();
  const chunks = async () =>
    (await db.select().from(knowledgeChunks)).map((c) => c.content);
  const listed = async (): Promise<Source[]> => {
    await idle();
    const res = await api().get(url).expect(200);
    return sourceSchema.array().parse(res.body);
  };
  const addText = async (text: string): Promise<string> => {
    const res = await api().post(`${url}/text`).send({ title: 'Prices', text });
    expect(res.status).toBe(202);
    await idle();
    return res.body.id;
  };
  const replace = (id: string, text: string, name = 'new.txt') =>
    api().put(`${url}/${id}/file`).attach('file', Buffer.from(text), name);

  it('accepts pasted text, then makes it ready in the background', async () => {
    const gate = Promise.withResolvers<void>();
    ai.gate = gate.promise;
    const res = await api()
      .post(`${url}/text`)
      .send({ title: 'ডেলিভারি', text: 'ডেলিভারি চার্জ ৬০ টাকা।' })
      .expect(202);
    expect(sourceSchema.parse(res.body)).toMatchObject({
      fileName: 'ডেলিভারি.txt',
      status: 'processing',
    });
    gate.resolve();
    expect(await listed()).toMatchObject([{ status: 'ready', chunkCount: 1 }]);
    const [row] = await db.select().from(knowledgeChunks);
    expect(row).toMatchObject({
      botId: DEFAULT_BOT_ID,
      content: 'ডেলিভারি চার্জ ৬০ টাকা।'.normalize('NFC'),
      embeddingModel: 'test-embedding',
    });
  });

  it('processes a Word file and keeps its Bangla file name', async () => {
    await api()
      .post(`${url}/files`)
      .attach('file', fixture('policy.docx'), 'ফেরত নীতি.docx')
      .expect(202);
    expect(await listed()).toMatchObject([
      { fileName: 'ফেরত নীতি.docx', sourceType: 'docx', status: 'ready' },
    ]);
    expect((await chunks()).join()).toContain('costs 60 BDT');
  });

  it('processes a Bangla PDF through transcription', async () => {
    ai.transcript = 'ফেরত নীতি';
    await api()
      .post(`${url}/files`)
      .attach('file', fixture('policy.pdf'), 'policy.pdf')
      .expect(202);
    expect(await listed()).toMatchObject([{ status: 'ready' }]);
    expect(await chunks()).toEqual(['ফেরত নীতি']);
  });

  it('saves one chunk for each CSV row, with its images', async () => {
    await api()
      .post(`${url}/files`)
      .attach(
        'file',
        Buffer.from(
          'Product,Price,Image\nPanjabi,1450,https://a.test/p.jpg\nSaree,2200,',
        ),
        'products.csv',
      )
      .expect(202);
    expect(await listed()).toMatchObject([
      { sourceType: 'csv', status: 'ready', chunkCount: 2 },
    ]);
    const rows = await db.select().from(knowledgeChunks);
    expect(rows.map(({ content, images }) => ({ content, images }))).toEqual(
      expect.arrayContaining([
        {
          content: 'Product: Panjabi | Price: 1450',
          images: [{ url: 'https://a.test/p.jpg', caption: 'Panjabi' }],
        },
        { content: 'Product: Saree | Price: 2200', images: [] },
      ]),
    );
  });

  describe('images', () => {
    const photo = () =>
      sharp({
        create: { width: 2000, height: 1000, channels: 3, background: '#fff' },
      })
        .jpeg()
        // Turned by 90 degrees, with the place where it was taken.
        .withExif({
          IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 48/1 0/1' },
        })
        .withMetadata({ orientation: 6 })
        .toBuffer();
    const upload = (data: Buffer, name: string) =>
      api().post(`${url}/files`).attach('file', data, name);

    it('describes a photo and serves it without its hidden details', async () => {
      await upload(await photo(), 'সাদা পাঞ্জাবি.JPG').expect(202);
      const [source] = await listed();
      expect(source).toMatchObject({ sourceType: 'image', status: 'ready' });
      expect(source!.fileUrl).toMatch(/^http:\/\/api\.test\/api\/images\//);

      const [chunk] = await db.select().from(knowledgeChunks);
      expect(chunk!.content).toBe(
        'Name: সাদা পাঞ্জাবি\nWhite panjabi\nবাংলায়: সাদা পাঞ্জাবি'.normalize(
          'NFC',
        ),
      );
      const path = new URL(source!.fileUrl!).pathname;
      expect(chunk!.images).toEqual([
        { url: path, caption: 'সাদা পাঞ্জাবি'.normalize('NFC') },
      ]);

      const res = await api()
        .get(path)
        .set('Origin', 'http://shop.test')
        .expect(200)
        .expect('content-type', 'image/webp')
        .expect('access-control-allow-origin', '*');
      const image = await sharp(res.body).metadata();
      expect(image).toMatchObject({ width: 800, height: 1600 });
      expect(image.exif).toBeUndefined();

      await api().delete(`${url}/${source!.id}`).expect(204);
      await api().get(path).expect(404);
    });

    it('never serves a document as an image', async () => {
      await addText('Panjabi 1450');
      const [name] = files();
      await api().get(`/api/images/${DEFAULT_BOT_ID}/${name}`).expect(404);
      await api().get(`/api/images/${DEFAULT_BOT_ID}/..%2F${name}`).expect(400);
    });

    it('drops the image address when a document replaces the image', async () => {
      await upload(await photo(), 'a.jpg').expect(202);
      const [source] = await listed();
      await replace(source!.id, 'Panjabi 1600').expect(202);
      expect(await listed()).toMatchObject([
        { sourceType: 'text', fileUrl: null },
      ]);
      await api().get(new URL(source!.fileUrl!).pathname).expect(404);
    });

    it('rejects a damaged image, and explains when it cannot be described', async () => {
      const data = await photo();
      await upload(data.subarray(0, 200), 'a.jpg').expect(400);
      await upload(Buffer.from('hello'), 'a.png').expect(400);
      ai.description = '';
      await upload(data, 'a.png').expect(202);
      expect(await listed()).toMatchObject([
        {
          status: 'failed',
          errorMessage: 'The AI could not describe this image.',
        },
      ]);
    });
  });

  it('accepts a long Bangla paste', async () => {
    await addText('দাম ৬০ টাকা। '.repeat(15_000));
    expect(await listed()).toMatchObject([{ status: 'ready' }]);
  });

  it('explains why a file without text failed', async () => {
    await api()
      .post(`${url}/files`)
      .attach('file', fixture('no-text.pdf'), 'scan.pdf')
      .expect(202);
    expect(await listed()).toMatchObject([
      { status: 'failed', errorMessage: 'No text was found in the file.' },
    ]);
  });

  it('rejects bad uploads without leaving anything behind', async () => {
    const upload = (data: Buffer, name: string) =>
      api().post(`${url}/files`).attach('file', data, name);
    expect((await upload(Buffer.from('MZ'), 'virus.exe')).status).toBe(400);
    expect((await upload(Buffer.from('hello'), 'fake.pdf')).status).toBe(400);
    expect((await upload(Buffer.alloc(0), 'empty.txt')).status).toBe(400);
    expect((await upload(Buffer.alloc(1_100_000, 'a'), 'big.txt')).status).toBe(
      413,
    );
    expect((await api().post(`${url}/files`)).status).toBe(400);
    expect(await listed()).toEqual([]);
    expect(files()).toEqual([]);
  });

  it('replaces the content and deletes the old file', async () => {
    const id = await addText('Panjabi 1450');
    const before = files();
    await replace(id, 'Panjabi 1600').expect(202);
    expect(await listed()).toMatchObject([
      { id, fileName: 'new.txt', status: 'ready' },
    ]);
    expect(await chunks()).toEqual(['Panjabi 1600']);
    expect(files()).toHaveLength(1);
    expect(files()).not.toEqual(before);
  });

  it('keeps answering from the old content while replacing, and refuses a second replace', async () => {
    const id = await addText('Panjabi 1450');
    const gate = Promise.withResolvers<void>();
    ai.gate = gate.promise;
    await replace(id, 'Panjabi 1600').expect(202);
    expect(await chunks()).toEqual(['Panjabi 1450']);
    await replace(id, 'Panjabi 1700').expect(409);
    gate.resolve();
    await idle();
    expect(await chunks()).toEqual(['Panjabi 1600']);
    expect(files()).toHaveLength(1);
  });

  it('keeps the old content and file when a replace fails', async () => {
    const id = await addText('Panjabi 1450');
    const before = files();
    ai.failure = new Error('secret internal detail');
    await replace(id, 'Panjabi 1600').expect(202);
    expect(await listed()).toMatchObject([
      {
        fileName: 'Prices.txt',
        status: 'ready',
        errorMessage: 'Processing failed. Please try again.',
      },
    ]);
    expect(await chunks()).toEqual(['Panjabi 1450']);
    expect(files()).toEqual(before);
  });

  it('deletes the source, its chunks and its file', async () => {
    const id = await addText('Panjabi 1450');
    await api().delete(`${url}/${id}`).expect(204);
    expect(await listed()).toEqual([]);
    expect(await chunks()).toEqual([]);
    expect(files()).toEqual([]);
    await api().delete(`${url}/${id}`).expect(404);
  });

  it('leaves nothing behind when a source is deleted while processing', async () => {
    const gate = Promise.withResolvers<void>();
    ai.gate = gate.promise;
    const res = await api().post(`${url}/text`).send({ title: 'a', text: 'b' });
    await api().delete(`${url}/${res.body.id}`).expect(204);
    gate.resolve();
    expect(await listed()).toEqual([]);
    expect(await chunks()).toEqual([]);
    expect(files()).toEqual([]);
  });

  it("never touches another bot's source", async () => {
    const id = await addText('Panjabi 1450');
    // Both bots belong to the same owner, so only the source can be refused.
    const [mine] = await db.select().from(bots);
    const [other] = await db
      .insert(bots)
      .values({ ownerId: mine!.ownerId })
      .returning();
    const otherUrl = `/api/bots/${other!.id}/sources`;
    expect((await api().get(otherUrl)).body).toEqual([]);
    await api().delete(`${otherUrl}/${id}`).expect(404);
    await api()
      .put(`${otherUrl}/${id}/file`)
      .attach('file', Buffer.from('stolen'), 'x.txt')
      .expect(404);
    expect(await chunks()).toEqual(['Panjabi 1450']);
    await api().get(`/api/bots/${crypto.randomUUID()}/sources`).expect(404);
  });

  it('recovers interrupted sources on start', async () => {
    const kept = await addText('Panjabi 1450');
    await db.insert(sources).values({
      botId: DEFAULT_BOT_ID,
      fileName: 'first.txt',
      sourceType: 'text',
      storageKey: 'x',
    });
    await db
      .update(sources)
      .set({ status: 'processing' })
      .where(eq(sources.id, kept));
    await app.get(IngestionService).recoverInterrupted();
    const byName = Object.fromEntries(
      (await listed()).map((s) => [s.fileName, s.status]),
    );
    expect(byName).toEqual({ 'Prices.txt': 'ready', 'first.txt': 'failed' });
  });

  it('refuses to start when the chunks come from another embedding model', async () => {
    await addText('Panjabi 1450');
    await expect(
      createTestApp({ env: { GEMINI_EMBEDDING_MODEL: 'newer-model' } }),
    ).rejects.toThrow(/test-embedding/);
  });

  describe('websites', () => {
    let read: MockInstance<CrawlerService['read']>;
    const website = (text: string) => ({
      pages: 3,
      partial: false,
      chunks: [{ content: text, images: [] }],
    });
    const addUrl = (body: object) => api().post(`${url}/url`).send(body);

    beforeEach(() => {
      read = vi
        .spyOn(app.get(CrawlerService), 'read')
        .mockResolvedValue(website('Delivery in the whole country'));
    });

    it('reads a website in the background', async () => {
      const res = await addUrl({ url: 'www.shop.test', wholeSite: true });
      expect(res.status).toBe(202);
      expect(res.body).toMatchObject({
        fileName: 'shop.test',
        sourceType: 'url',
        status: 'processing',
      });
      expect(await listed()).toMatchObject([
        { fileName: 'shop.test (3 pages)', status: 'ready', chunkCount: 1 },
      ]);
      expect(read).toHaveBeenCalledWith({
        url: 'https://www.shop.test',
        wholeSite: true,
      });
      expect(await chunks()).toEqual(['Delivery in the whole country']);
    });

    it('reads it again, and keeps the old content when that fails', async () => {
      const { body } = await addUrl({ url: 'shop.test', wholeSite: true });
      await idle();
      read.mockResolvedValueOnce(website('New text'));
      await api().post(`${url}/${body.id}/refresh`).expect(202);
      await idle();
      expect(await chunks()).toEqual(['New text']);

      read.mockRejectedValueOnce(new PageError('The website is down.'));
      await api().post(`${url}/${body.id}/refresh`).expect(202);
      expect(await listed()).toMatchObject([
        { status: 'ready', errorMessage: 'The website is down.' },
      ]);
      expect(await chunks()).toEqual(['New text']);
      // The address is still there for the next try.
      expect(files()).toHaveLength(1);
    });

    it('does not read it twice at the same time', async () => {
      const gate = Promise.withResolvers<void>();
      ai.gate = gate.promise;
      const { body } = await addUrl({ url: 'shop.test', wholeSite: false });
      await api().post(`${url}/${body.id}/refresh`).expect(409);
      gate.resolve();
      await idle();
    });

    it('refuses addresses that are not websites', async () => {
      for (const address of [
        '',
        'file:///etc/passwd',
        'ftp://shop.test',
        'https://user:secret@shop.test',
      ]) {
        const res = await addUrl({ url: address, wholeSite: false });
        expect(res.status).toBe(400);
      }
      expect(read).not.toHaveBeenCalled();
    });

    it('refuses to read a file again', async () => {
      const id = await addText('Prices');
      await api().post(`${url}/${id}/refresh`).expect(400);
    });
  });
});
