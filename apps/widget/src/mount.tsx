import { type BotPreview, ChatSession } from '@asko/shared/browser';
import { render } from 'preact';
import { createApi, HttpError } from './api';
import { loadChat, saveChat } from './saved-chat';
import { refusal, textsFor } from './texts';
import { Widget } from './widget';
import styles from './widget.css?inline';

/** Shows the widget, or nothing when the bot cannot be loaded. */
export async function mountWidget({
  botId,
  apiUrl,
  preview,
}: {
  botId: string;
  apiUrl: string;
  /** Other settings to try, from the home page of Asko. The server checks them. */
  preview?: BotPreview | undefined;
}): Promise<HTMLElement | undefined> {
  // The script can be on a page twice, for example from a theme and a plugin.
  if (document.querySelector('[data-asko-bot]')) return undefined;
  const host = document.createElement('div');
  host.dataset.askoBot = botId;
  // Next to <body>, not in it: a transform on <body> would move the widget.
  document.documentElement.append(host);

  const api = createApi(apiUrl, botId, preview);
  let bot;
  try {
    bot = { ...(await api.getBot()), ...preview };
  } catch (error) {
    console.error(
      error instanceof HttpError && error.status === 403
        ? `[asko] ${location.hostname} is not in the list of websites in Bot settings, so the chat is not shown.`
        : '[asko] The chat could not be loaded.',
      error,
    );
    host.remove();
    return undefined;
  }

  const texts = textsFor(bot.welcomeMessage);
  // A try with other settings starts fresh, and is not mixed with the real chat.
  const saved = preview ? { messages: [] } : loadChat(botId);
  const session = new ChatSession({
    botId,
    open: api.chat,
    describeError: (code, cause) =>
      refusal(texts, cause) ?? (code === 'busy' ? texts.busy : texts.failed),
    messages: saved.messages,
    conversationId: saved.conversationId,
    rate: api.rate,
  });
  session.subscribe(() => {
    if (!session.streaming && !preview) {
      saveChat(botId, session.get(), session.conversationId);
    }
  });

  const root = host.attachShadow({ mode: 'open' });
  // Not a <style> element, which a site's Content-Security-Policy can block.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  root.adoptedStyleSheets = [sheet];
  render(<Widget bot={bot} session={session} api={api} texts={texts} />, root);
  return host;
}

/** The settings in data-preview, or nothing when they are missing or broken. */
export function readPreview(json: string | undefined): BotPreview | undefined {
  if (!json) return undefined;
  try {
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== 'object') return undefined;
    const preview: BotPreview = {};
    for (const key of [
      'name',
      'systemPrompt',
      'themeColor',
      'welcomeMessage',
      'voice',
    ] as const) {
      const field: unknown = Reflect.get(value, key);
      if (typeof field === 'string' && field.trim()) {
        Object.assign(preview, { [key]: field.trim() });
      }
    }
    if (preview.themeColor && !/^#[0-9a-f]{6}$/i.test(preview.themeColor)) {
      delete preview.themeColor;
    }
    return preview;
  } catch {
    return undefined;
  }
}
