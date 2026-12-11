import type { SessionMessage } from '@asko/shared/browser';
import { Markdown } from './markdown';
import type { Texts } from './texts';

export function Message({
  message,
  texts,
  onRetry,
}: {
  message: SessionMessage;
  texts: Texts;
  onRetry?: (() => void) | undefined;
}) {
  const { role, content, image, streaming, error } = message;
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
