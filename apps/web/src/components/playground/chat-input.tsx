'use client';

import { prepareChatImage } from '@asko/shared';
import {
  ImagePlus,
  LoaderCircle,
  Mic,
  SendHorizontal,
  Square,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { chatImageUrl } from '@/lib/use-chat';
import { useDictation } from '@/lib/use-dictation';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';

const MAX_MESSAGE_LENGTH = 2_000;

export function ChatInput({
  botId,
  streaming,
  onSend,
  onStop,
}: {
  botId: string;
  streaming: boolean;
  onSend: (text: string, image?: string) => void;
  onStop: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [image, setImage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const dictation = useDictation(botId, (spoken) => {
    // Added to the draft, so the visitor can correct it before sending.
    setDraft((old) =>
      (old.trim() ? `${old.trimEnd()} ${spoken}` : spoken).slice(
        0,
        MAX_MESSAGE_LENGTH,
      ),
    );
    textInput.current?.focus();
  });

  const text = draft.trim();
  const canSend =
    (text.length > 0 || image !== undefined) &&
    !streaming &&
    dictation.state === 'idle';

  function send() {
    if (!canSend) return;
    onSend(text, image);
    setDraft('');
    setImage(undefined);
    setError(undefined);
  }

  async function attach(file: File | undefined) {
    if (!file) return;
    setError(undefined);
    try {
      setImage(await prepareChatImage(file));
    } catch {
      setError('This image could not be read. Try a JPG or PNG file.');
    }
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {error && <Alert onDismiss={() => setError(undefined)}>{error}</Alert>}
      {dictation.error && (
        <Alert onDismiss={dictation.dismissError}>{dictation.error}</Alert>
      )}
      {dictation.state !== 'idle' && (
        <div className="flex items-center gap-2 px-1 text-sm text-slate-700">
          {dictation.state === 'recording' ? (
            <>
              <span
                aria-hidden
                className="size-2.5 animate-pulse rounded-full bg-red-600"
              />
              <span role="status">
                Listening. Press stop when you are done.
              </span>
              <span className="tabular-nums" aria-hidden>
                {dictation.seconds} s
              </span>
            </>
          ) : (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              <span role="status">Writing down what you said…</span>
            </>
          )}
          <Button
            variant="ghost"
            className="ml-auto"
            onClick={dictation.cancel}
          >
            Cancel
          </Button>
        </div>
      )}
      {image && (
        <div className="relative self-start">
          {/* eslint-disable-next-line next/no-img-element */}
          <img
            src={chatImageUrl(image)}
            alt="Attached"
            className="size-20 rounded-lg border border-slate-200 object-cover"
          />
          <button
            type="button"
            aria-label="Remove image"
            onClick={() => setImage(undefined)}
            className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-slate-800 text-white hover:bg-slate-950"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            void attach(event.target.files?.[0]);
            // Lets the same file be chosen again.
            event.target.value = '';
          }}
        />
        <Button
          variant="ghost"
          className="size-11 px-0"
          aria-label="Attach an image"
          title="Attach an image"
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus className="size-5" aria-hidden />
        </Button>
        {dictation.state === 'recording' ? (
          <Button
            variant="danger"
            className="size-11 px-0"
            aria-label="Stop recording"
            title="Stop recording"
            onClick={dictation.stop}
          >
            <Square className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button
            variant="ghost"
            className="size-11 px-0"
            aria-label="Speak instead of typing"
            title="Speak instead of typing"
            disabled={dictation.state === 'writing'}
            onClick={dictation.start}
          >
            <Mic className="size-5" aria-hidden />
          </Button>
        )}
        <textarea
          ref={textInput}
          aria-label="Your message"
          className="input field-sizing-content max-h-40 min-h-11 flex-1 resize-none"
          rows={1}
          value={draft}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder="Ask something as a customer would"
          onChange={(event) => setDraft(event.target.value)}
          onPaste={(event) => {
            const file = [...event.clipboardData.files].find((f) =>
              f.type.startsWith('image/'),
            );
            if (!file) return;
            event.preventDefault();
            void attach(file);
          }}
          onKeyDown={(event) => {
            // While a Bangla keyboard is composing, Enter belongs to the keyboard.
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              send();
            }
          }}
        />
        {streaming ? (
          <Button className="size-11 px-0" aria-label="Stop" onClick={onStop}>
            <Square className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button
            type="submit"
            variant="primary"
            className="size-11 px-0"
            aria-label="Send"
            disabled={!canSend}
          >
            <SendHorizontal className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </form>
  );
}
