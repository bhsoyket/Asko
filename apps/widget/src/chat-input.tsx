import { addSpoken, Dictation, prepareChatImage } from '@asko/shared/browser';
import { useEffect, useRef, useState } from 'preact/hooks';
import { type Api, HttpError } from './api';
import { Icon } from './icons';
import type { Texts } from './texts';
import { useStore } from './use-store';

const MAX_MESSAGE_LENGTH = 2_000;

const LANGUAGES = [
  { code: 'bn-BD', name: 'বাংলা' },
  { code: 'en-US', name: 'English' },
] as const;

export function ChatInput({
  open,
  api,
  texts,
  streaming,
  onSend,
  onStop,
}: {
  open: boolean;
  api: Api;
  texts: Texts;
  streaming: boolean;
  onSend: (text: string, image?: string) => void;
  onStop: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [image, setImage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);

  const [dictation] = useState(
    () =>
      new Dictation({
        language: texts.speechLanguage,
        transcribe: api.transcribe,
        onText(spoken) {
          // Added to the draft, so the visitor can correct it before sending.
          setDraft((old) => addSpoken(old, spoken, MAX_MESSAGE_LENGTH));
          textInput.current?.focus();
        },
        describeError: (problem, cause) =>
          cause instanceof HttpError && cause.status === 429
            ? texts.busy
            : {
                denied: texts.micDenied,
                unavailable: texts.micUnavailable,
                failed: texts.micFailed,
                silent: texts.micSilent,
              }[problem],
      }),
  );
  const voice = useStore(dictation);

  useEffect(() => {
    if (!open) return undefined;
    // On a phone this would open the keyboard over the welcome message.
    if (matchMedia('(hover: hover)').matches) textInput.current?.focus();
    return () => dictation.cancel();
  }, [dictation, open]);

  // Long speech grows out of the box. Its newest words should stay in view.
  useEffect(() => {
    const box = textInput.current;
    if (box && voice.heard) box.scrollTop = box.scrollHeight;
  }, [voice.heard]);

  const text = draft.trim();
  const canSend = (text || image) && !streaming && voice.phase === 'idle';
  const problem = error ?? voice.error;

  function dismissErrors() {
    setError(undefined);
    if (voice.error) dictation.dismissError();
  }

  function send() {
    if (!canSend) return;
    onSend(text, image);
    setDraft('');
    setImage(undefined);
    dismissErrors();
  }

  async function attach(file: File | undefined) {
    if (!file) return;
    dismissErrors();
    try {
      setImage(await prepareChatImage(file));
    } catch {
      setError(texts.badPhoto);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {problem && (
        <div class="alert" role="alert">
          {problem}
        </div>
      )}
      {voice.phase !== 'idle' && (
        <div class="voice">
          {voice.phase === 'recording' && <i />}
          <span role="status">
            {voice.phase === 'recording' ? texts.listening : texts.transcribing}
          </span>
          {voice.live && (
            <span
              class="languages"
              role="group"
              aria-label={texts.languageYouSpeak}
            >
              {LANGUAGES.map(({ code, name }) => (
                <button
                  type="button"
                  aria-pressed={voice.language === code}
                  onClick={() => dictation.setLanguage(code)}
                >
                  {name}
                </button>
              ))}
            </span>
          )}
          <button
            type="button"
            class="cancel"
            onClick={() => dictation.cancel()}
          >
            {texts.cancel}
          </button>
        </div>
      )}
      {image && (
        <div class="attached">
          <img src={`data:image/jpeg;base64,${image}`} alt={texts.yourPhoto} />
          <button
            type="button"
            aria-label={texts.removePhoto}
            onClick={() => setImage(undefined)}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
      <div class="controls">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={({ currentTarget }) => {
            void attach(currentTarget.files?.[0]);
            // Lets the same file be chosen again.
            currentTarget.value = '';
          }}
        />
        <button
          type="button"
          aria-label={texts.attach}
          title={texts.attach}
          onClick={() => fileInput.current?.click()}
        >
          <Icon name="photo" />
        </button>
        {/* Browsers have no microphone for pages without HTTPS. */}
        {'mediaDevices' in navigator &&
          (voice.phase === 'recording' ? (
            <button
              type="button"
              class="recording"
              aria-label={texts.stopSpeaking}
              title={texts.stopSpeaking}
              onClick={() => dictation.stop()}
            >
              <Icon name="stop" />
            </button>
          ) : (
            <button
              type="button"
              aria-label={texts.speak}
              title={texts.speak}
              disabled={voice.phase === 'writing'}
              onClick={() => {
                setError(undefined);
                void dictation.start();
              }}
            >
              <Icon name="mic" />
            </button>
          ))}
        <textarea
          ref={textInput}
          rows={1}
          aria-label={texts.placeholder}
          placeholder={texts.placeholder}
          maxLength={MAX_MESSAGE_LENGTH}
          value={addSpoken(draft, voice.heard, MAX_MESSAGE_LENGTH)}
          readOnly={voice.live}
          onInput={({ currentTarget }) => setDraft(currentTarget.value)}
          onPaste={(event) => {
            const file = [...(event.clipboardData?.files ?? [])].find((f) =>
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
              !event.isComposing
            ) {
              event.preventDefault();
              send();
            }
          }}
        />
        {streaming ? (
          <button
            type="button"
            class="primary"
            aria-label={texts.stop}
            onClick={onStop}
          >
            <Icon name="stop" />
          </button>
        ) : (
          <button
            type="submit"
            class="primary"
            aria-label={texts.send}
            disabled={!canSend}
          >
            <Icon name="send" />
          </button>
        )}
      </div>
    </form>
  );
}
