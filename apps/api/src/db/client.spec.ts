import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '../config/env.js';
import { tlsFor } from './client.js';

const { DATABASE_CA_CERT } = parseEnv({
  DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
  GEMINI_API_KEY: 'key',
});

describe('tlsFor', () => {
  it('reaches a database on this computer without TLS', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      expect(
        tlsFor(new URL(`postgresql://u:p@${host}:5433/db`), undefined),
      ).toBe(false);
    }
  });

  it('checks the certificate of any other database', () => {
    const tls = tlsFor(
      new URL('postgresql://u:p@aws-0-x.pooler.supabase.com:5432/postgres'),
      DATABASE_CA_CERT,
    );
    expect(tls).toMatchObject({
      ca: expect.stringContaining('BEGIN CERTIFICATE'),
    });
    expect(tls).not.toHaveProperty('rejectUnauthorized');
  });

  it('refuses another database without an authority to check it against', () => {
    expect(() =>
      tlsFor(new URL('postgresql://u:p@db.example.com:5432/db'), undefined),
    ).toThrow(/DATABASE_CA_CERT/);
  });

  it("ships Supabase's root authority by default", () => {
    const cert = new X509Certificate(readFileSync(DATABASE_CA_CERT));
    expect(cert.subject).toContain('CN=Supabase Root 2021 CA');
    expect(cert.fingerprint256).toBe(
      '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA',
    );
  });
});
