import type { SessionMessage } from '@asko/shared/browser';
import type { ComponentChildren } from 'preact';
import { Icon } from './icons';
import { Markdown } from './markdown';
import type { Texts } from './texts';

export function Message({
  message,
  texts,
  onRetry,
  onRate,
  actions,
}: {
  message: SessionMessage;
  texts: Texts;
  onRetry?: (() => void) | undefined;
  onRate?: ((value: 1 | -1) => void) | undefined;
  /** The forms and buttons the bot asked for. */
  actions?: ComponentChildren;
}) {
  const { role, content, image, streaming, error, savedId, feedback } = message;
  if (role === 'user') {
    return (
      <div class="message user">
        <span class="sr-only">{texts.you}</span>
        {image && (
          <img src={`data:image/jpeg;base64,${image}`} alt={texts.yourPhoto} />
        )}
        {content}
      </div>
    );
  }
  return (
    <>
      {content ? (
        <div class="message bot">
          <Markdown text={content} />
        </div>
      ) : (
        streaming && (
          <div class="message bot typing">
            <span class="sr-only">{texts.writing}</span>
            <i />
            <i />
            <i />
          </div>
        )
      )}
      {actions}
      {content && savedId !== undefined && !streaming && onRate && (
        <div class="rating">
          <button
            type="button"
            aria-label={texts.helpful}
            title={texts.helpful}
            aria-pressed={feedback === 1}
            onClick={() => onRate(1)}
          >
            <Icon name="thumbsUp" />
          </button>
          <button
            type="button"
            aria-label={texts.notHelpful}
            title={texts.notHelpful}
            aria-pressed={feedback === -1}
            onClick={() => onRate(-1)}
          >
            <Icon name="thumbsDown" />
          </button>
        </div>
      )}
      {error && (
        <div class="alert" role="alert">
          {error}
          {onRetry && (
            <button type="button" onClick={onRetry}>
              {texts.retry}
            </button>
          )}
        </div>
      )}
    </>
  );
}
