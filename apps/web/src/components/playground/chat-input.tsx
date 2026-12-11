'use client';

import {
  addSpoken,
  type Bot,
  prepareChatImage,
  type SpeechLanguage,
} from '@asko/shared';
import {
  ImagePlus,
  LoaderCircle,
  Mic,
  SendHorizontal,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { chatImageUrl } from '@/lib/use-chat';
import { useDictation } from '@/lib/use-dictation';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';

const MAX_MESSAGE_LENGTH = 2_000;

export function ChatInput({
  bot,
  streaming,
  onSend,
  onStop,
}: {
  bot: Bot;
  streaming: boolean;
  onSend: (text: string, image?: string) => void;
  onStop: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [image, setImage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const voice = useDictation(bot, (spoken) => {
    // Added to the draft, so the visitor can correct it before sending.
    setDraft((old) => addSpoken(old, spoken, MAX_MESSAGE_LENGTH));
    textInput.current?.focus();
  });

  // Long speech grows out of the box. Its newest words should stay in view.
  useEffect(() => {
    const box = textInput.current;
    if (box && voice.heard) box.scrollTop = box.scrollHeight;
  }, [voice.heard]);

  const text = draft.trim();
  const canSend =
    (text.length > 0 || image !== undefined) &&
    !streaming &&
    voice.phase === 'idle';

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
      {voice.error && (
        <Alert onDismiss={() => voice.dictation.dismissError()}>
          {voice.error}
        </Alert>
      )}
      {voice.phase !== 'idle' && (
        <div className="flex items-center gap-2 px-1 text-sm text-slate-700">
          {voice.phase === 'recording' ? (
            <>
              <span
                aria-hidden
                className="size-2.5 animate-pulse rounded-full bg-red-600"
              />
              <span role="status">Listening…</span>
              <span className="tabular-nums" aria-hidden>
                {voice.seconds} s
              </span>
            </>
          ) : (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              <span role="status">Writing down what you said…</span>
            </>
          )}
          {voice.live && (
            <SpeechLanguageSwitch
              language={voice.language}
              onChange={(language) => voice.dictation.setLanguage(language)}
            />
          )}
          <Button
            variant="ghost"
            className="ml-auto"
            onClick={() => voice.dictation.cancel()}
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
        {voice.phase === 'recording' ? (
          <Button
            variant="danger"
            className="size-11 px-0"
            aria-label="Stop recording"
            title="Stop recording"
            onClick={() => voice.dictation.stop()}
          >
            <Square className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button
            variant="ghost"
            className="size-11 px-0"
            aria-label="Speak instead of typing"
            title="Speak instead of typing"
            disabled={voice.phase === 'writing'}
            onClick={() => void voice.dictation.start()}
          >
            <Mic className="size-5" aria-hidden />
          </Button>
        )}
        <textarea
          ref={textInput}
          aria-label="Your message"
          className="input field-sizing-content max-h-40 min-h-11 flex-1 resize-none"
          rows={1}
          value={addSpoken(draft, voice.heard, MAX_MESSAGE_LENGTH)}
          readOnly={voice.live}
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

const LANGUAGES = [
  { code: 'bn-BD', name: 'বাংলা' },
  { code: 'en-US', name: 'English' },
] as const;

function SpeechLanguageSwitch({
  language,
  onChange,
}: {
  language: SpeechLanguage;
  onChange: (language: SpeechLanguage) => void;
}) {
  return (
    <span
      role="group"
      aria-label="Language you speak"
      className="flex rounded-lg bg-slate-100 p-0.5"
    >
      {LANGUAGES.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          aria-pressed={language === code}
          onClick={() => onChange(code)}
          className="rounded-md px-2.5 py-1 text-slate-700 aria-pressed:bg-white aria-pressed:font-medium aria-pressed:text-slate-950 aria-pressed:shadow-sm"
        >
          {name}
        </button>
      ))}
    </span>
  );
}
