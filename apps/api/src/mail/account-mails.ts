import type { Mail } from './mail.service.js';

type Content = Omit<Mail, 'to'>;

export function verifyMail(link: string): Content {
  return write({
    subject: 'Confirm your email for Asko',
    intro:
      'Please confirm that this is your email address. After that your bots can answer and read your sources.',
    button: 'Confirm my email',
    link,
    note: 'The link works for 3 days. If you did not create an Asko account, ignore this email.',
  });
}

export function resetMail(link: string): Content {
  return write({
    subject: 'Reset your Asko password',
    intro: 'Someone asked to reset the password of your Asko account.',
    button: 'Choose a new password',
    link,
    note: 'The link works once, for 1 hour. If this was not you, ignore this email. Your password stays the same.',
  });
}

/** Everything here is our own text, so nothing has to be escaped. */
function write({
  subject,
  intro,
  button,
  link,
  note,
}: Record<'subject' | 'intro' | 'button' | 'link' | 'note', string>): Content {
  return {
    subject,
    text: `${intro}\n\n${button}:\n${link}\n\n${note}`,
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;font:16px/1.5 system-ui,sans-serif;color:#0f172a">
    <p style="font-size:20px;font-weight:600">Asko</p>
    <p>${intro}</p>
    <p style="margin:24px 0">
      <a href="${link}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#1d4ed8;color:#ffffff;text-decoration:none">${button}</a>
    </p>
    <p style="font-size:14px;color:#475569">If the button does not work, open this link:<br>${link}</p>
    <p style="font-size:14px;color:#475569">${note}</p>
  </body>
</html>`,
  };
}
