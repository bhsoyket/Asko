import { Logger } from '@nestjs/common';
import { afterEach, expect, it, vi } from 'vitest';
import { testEnv } from '../../test/test-env.js';
import { resetMail } from './account-mails.js';
import { MailService } from './mail.service.js';

const mail = { to: 'owner@shop.test', ...resetMail('http://web.test/r#abc') };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(key: string, answer = () => Response.json({ id: '1' })) {
  const fetchMock = vi.fn<typeof fetch>(async () => answer());
  vi.stubGlobal('fetch', fetchMock);
  const service = new MailService({ ...testEnv, RESEND_API_KEY: key });
  return { fetchMock, service };
}

it('sends through Resend', async () => {
  const { fetchMock, service } = setup('re_test');
  await service.send(mail);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe('https://api.resend.com/emails');
  const headers = new Headers(init!.headers);
  expect(headers.get('authorization')).toBe('Bearer re_test');
  expect(headers.get('user-agent')).toBeTruthy();
  expect(init!.body).toBe(JSON.stringify({ from: testEnv.MAIL_FROM, ...mail }));
});

it('fails when Resend refuses', async () => {
  const { service } = setup('re_test', () =>
    Response.json({ message: 'no domain' }, { status: 403 }),
  );
  await expect(service.send(mail)).rejects.toThrow(/403.*no domain/);
});

it('writes the email to the log when there is no key', async () => {
  const log = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
  const { fetchMock, service } = setup('');
  await service.send(mail);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(String(log.mock.calls[0])).toContain('http://web.test/r#abc');
});
