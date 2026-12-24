import { ChatSession } from '@asko/shared/browser';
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
}: {
  botId: string;
  apiUrl: string;
}): Promise<HTMLElement | undefined> {
  // The script can be on a page twice, for example from a theme and a plugin.
  if (document.querySelector('[data-asko-bot]')) return undefined;
  const host = document.createElement('div');
  host.dataset.askoBot = botId;
  // Next to <body>, not in it: a transform on <body> would move the widget.
  document.documentElement.append(host);

  const api = createApi(apiUrl, botId);
  let bot;
  try {
    bot = await api.getBot();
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
  const saved = loadChat(botId);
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
    if (!session.streaming) {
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
