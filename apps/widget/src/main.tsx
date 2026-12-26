import { mountWidget, readPreview } from './mount';

// currentScript is null for module scripts, which is how the dev page loads this file.
const script =
  document.currentScript instanceof HTMLScriptElement
    ? document.currentScript
    : document.querySelector<HTMLScriptElement>('script[data-bot-id]');

const botId = script?.dataset.botId;
if (script && botId) {
  void mountWidget({
    botId,
    apiUrl: new URL(script.src).origin,
    preview: readPreview(script.dataset.preview),
  });
} else {
  console.error('[asko] data-bot-id is missing on the script tag');
}
