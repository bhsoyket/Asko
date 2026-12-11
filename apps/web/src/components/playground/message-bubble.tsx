import { chatImageUrl } from '@/lib/use-chat';
import { type SessionMessage, textColorOn } from '@asko/shared';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Markdown } from './markdown';

export function MessageBubble({
  message,
  themeColor,
  onRetry,
}: {
  message: SessionMessage;
  themeColor: string;
  onRetry?: (() => void) | undefined;
}) {
  if (message.role === 'user') {
    return (
      <div
        className="max-w-[80%] self-end rounded-2xl rounded-br-md px-4 py-2 break-words whitespace-pre-wrap"
        style={{ background: themeColor, color: textColorOn(themeColor) }}
      >
        <span className="sr-only">You: </span>
        {message.image && (
          // eslint-disable-next-line next/no-img-element
          <img
            src={chatImageUrl(message.image)}
            alt="Sent by you"
            className="my-1 max-h-56 rounded-lg"
          />
        )}
        {message.content}
      </div>
    );
  }
  return (
    <div className="flex max-w-[85%] flex-col gap-2 self-start">
      {(message.content || message.streaming) && (
        <div className="rounded-2xl rounded-bl-md bg-slate-100 px-4 py-2 break-words">
          <span className="sr-only">Bot: </span>
          {message.content ? (
            <Markdown>{message.content}</Markdown>
          ) : (
            <Typing />
          )}
        </div>
      )}
      {message.error && (
        <Alert>
          {message.error}
          {onRetry && (
            <Button className="mt-2 flex" onClick={onRetry}>
              Try again
            </Button>
          )}
        </Alert>
      )}
    </div>
  );
}

function Typing() {
  return (
    <span className="flex h-6 items-center gap-1">
      <span className="sr-only">Writing an answer</span>
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="size-2 animate-pulse rounded-full bg-slate-500"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
