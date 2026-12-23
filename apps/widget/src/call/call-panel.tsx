import { useEffect, useRef } from 'preact/hooks';
import { HttpError } from '../api';
import { Icon } from '../icons';
import { refusal, type Texts } from '../texts';
import { useStore } from '../use-store';
import type { CallState, LiveCall } from './live-call';

/** Takes the place of the message box while a call is on. */
export function CallPanel({ call, texts }: { call: LiveCall; texts: Texts }) {
  const state = useStore(call);
  const hangUp = useRef<HTMLButtonElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const live = call.active;

  // Keyboard users land on the button they need next.
  useEffect(() => {
    (live ? hangUp : again).current?.focus();
  }, [live]);

  if (!live) {
    return (
      <div class="call">
        <p
          class={state.phase === 'failed' ? 'alert' : 'call-status'}
          role="alert"
        >
          {state.phase === 'failed'
            ? problemText(state, texts)
            : texts.callEnded}
        </p>
        <div class="call-buttons">
          <button
            ref={again}
            type="button"
            class="call-again"
            onClick={() => void call.start()}
          >
            <Icon name="phone" />
            {texts.callAgain}
          </button>
          <button type="button" onClick={() => call.dismiss()}>
            {texts.typeInstead}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="call" data-phase={state.phase}>
      <p class="call-status" role="status">
        <i />
        {statusText(state, texts)}
      </p>
      {/* The words, for those who cannot hear well or are in a noisy place. */}
      <p class="caption" aria-live="off">
        {state.caption}
      </p>
      <div class="call-buttons">
        <button
          type="button"
          class={state.muted ? 'muted' : undefined}
          aria-pressed={state.muted}
          disabled={state.phase === 'connecting'}
          onClick={() => call.setMuted(!state.muted)}
        >
          <Icon name={state.muted ? 'micOff' : 'mic'} />
          {state.muted ? texts.unmute : texts.mute}
        </button>
        <button
          ref={hangUp}
          type="button"
          class="hang-up"
          onClick={() => call.end()}
        >
          <Icon name="hangUp" />
          {texts.hangUp}
        </button>
      </div>
    </div>
  );
}

function statusText(state: CallState, texts: Texts): string {
  if (state.phase === 'connecting') return texts.callConnecting;
  if (state.muted) return texts.callMuted;
  return state.phase === 'speaking' ? texts.callSpeaking : texts.callListening;
}

function problemText(state: CallState, texts: Texts): string {
  switch (state.problem) {
    case 'denied':
      return texts.micDenied;
    case 'unavailable':
      return texts.callUnavailable;
    case 'busy':
      return texts.busy;
    case 'refused':
      return (
        (state.status && refusal(texts, new HttpError(state.status))) ||
        texts.callFailed
      );
    default:
      return texts.callFailed;
  }
}
