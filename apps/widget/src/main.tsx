import { mountWidget } from './mount';

// currentScript is null for module scripts, which is how the Vite dev page loads this file.
const script =
  document.currentScript ??
  document.querySelector<HTMLScriptElement>('script[data-bot-id]');
const botId = script?.dataset.botId;

function start() {
  if (botId) mountWidget(botId);
  else console.error('[asko] data-bot-id is missing on the script tag');
}

if (document.body) start();
else document.addEventListener('DOMContentLoaded', start);
