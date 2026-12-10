import { render } from 'preact';
import styles from './widget.css?inline';

/** Renders into a shadow root so the host page's CSS cannot reach the widget. */
export function mountWidget(botId: string): HTMLElement {
  const host = document.createElement('div');
  host.dataset.askoBot = botId;
  const root = host.attachShadow({ mode: 'open' });
  render(
    <>
      <style>{styles}</style>
      <button type="button" class="bubble" aria-label="Open chat">
        💬
      </button>
    </>,
    root,
  );
  document.body.append(host);
  return host;
}
