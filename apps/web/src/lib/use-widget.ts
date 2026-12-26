import type { BotPreview } from '@asko/shared';
import { useEffect } from 'react';
import { API_URL } from './config';

/**
 * Puts the real widget of a bot in the corner of the page, as a website gets it with
 * the embed code. A new `version` (or bot) loads it again; null takes it away.
 */
export function useWidget(
  botId: string | null,
  version: string = botId ?? '',
  /** Settings to try instead of the saved ones, on an example bot. */
  preview?: BotPreview,
) {
  const previewJson = preview ? JSON.stringify(preview) : '';
  useEffect(() => {
    if (!botId) return undefined;
    const script = document.createElement('script');
    script.src = `${API_URL}/asko-widget.js`;
    script.dataset.botId = botId;
    if (previewJson) script.dataset.preview = previewJson;
    script.async = true;
    document.body.append(script);
    return () => {
      script.remove();
      document.querySelectorAll('[data-asko-bot]').forEach((e) => e.remove());
    };
  }, [botId, version, previewJson]);
}

/** The widget's own bubble, inside its shadow root. */
function bubble() {
  const found = document
    .querySelector('[data-asko-bot]')
    ?.shadowRoot?.querySelector('.bubble');
  return found instanceof HTMLElement ? found : null;
}

/** Opens the chat, waiting a few seconds for a widget that is still loading. */
export function openChat(tries = 50) {
  const found = bubble();
  if (found) {
    if (found.getAttribute('aria-expanded') !== 'true') found.click();
    return;
  }
  if (tries > 0) setTimeout(() => openChat(tries - 1), 100);
}
