import {
  type ChatSession,
  type PublicBot,
  textColorOn,
} from '@asko/shared/browser';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Action } from './actions';
import type { Api } from './api';
import { openCallAudio } from './call/audio';
import { CallPanel } from './call/call-panel';
import { LiveCall } from './call/live-call';
import { ChatInput } from './chat-input';
import { Icon } from './icons';
import { PictureActions } from './markdown';
import { Message } from './message';
import type { Texts } from './texts';
import { useStore } from './use-store';

export function Widget({
  bot,
  session,
  api,
  texts,
}: {
  bot: PublicBot;
  session: ChatSession;
  api: Api;
  texts: Texts;
}) {
  // Undefined until the first click, so a visitor who never chats loads nothing more.
  const [open, setOpen] = useState<boolean>();
  const bubble = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  // Only now, because small screens hide the bubble while the chat is open.
  useEffect(() => {
    if (open === false) bubble.current?.focus();
  }, [open]);

  return (
    <div
      class="widget"
      data-open={open === true}
      style={{
        '--theme': bot.themeColor,
        '--on-theme': textColorOn(bot.themeColor),
      }}
      onKeyDown={(event) => {
        // The site's own keyboard shortcuts must not react to a message being typed.
        event.stopPropagation();
        if (event.key === 'Escape' && !event.isComposing && open) close();
      }}
      onKeyUp={(event) => event.stopPropagation()}
      onKeyPress={(event) => event.stopPropagation()}
    >
      {/* Stays after closing, so a message half written is still there. */}
      {open !== undefined && (
        <ChatWindow
          open={open}
          bot={bot}
          session={session}
          api={api}
          texts={texts}
          onClose={close}
        />
      )}
      <button
        ref={bubble}
        type="button"
        class="bubble"
        aria-label={open ? texts.closeChat : texts.openChat}
        aria-expanded={open === true}
        onClick={() => setOpen(!open)}
      >
        <Icon name={open ? 'close' : 'chat'} />
      </button>
    </div>
  );
}

function ChatWindow({
  open,
  bot,
  session,
  api,
  texts,
  onClose,
}: {
  open: boolean;
  bot: PublicBot;
  session: ChatSession;
  api: Api;
  texts: Texts;
  onClose: () => void;
}) {
  const messages = useStore(session);
  const list = useRef<HTMLDivElement>(null);
  const followEnd = useRef(true);
  const [call] = useState(
    () =>
      new LiveCall({
        startCall: api.startCall,
        search: api.searchForCall,
        runTool: api.runCallTool,
        openAudio: openCallAudio,
        onTurn: (role, text, { callToken, unanswered }) => {
          followEnd.current = true;
          session.add(role, text);
          // Kept for the shop's inbox. A lost turn is no reason to stop the call.
          void api
            .saveCallTurn({
              callToken,
              conversationId: session.conversationId,
              role,
              content: text,
              unanswered,
            })
            .catch(() => {});
        },
        onAction: (action) => {
          followEnd.current = true;
          session.showAction(action);
        },
      }),
  );
  const [pictureActions] = useState(() => ({
    label: texts.orderThis,
    onOrder: (product: string) => {
      followEnd.current = true;
      session.showAction({ kind: 'order', product });
    },
  }));
  const { phase } = useStore(call);

  // A call in a closed window would go on talking unseen.
  useEffect(() => {
    if (!open) call.dismiss();
  }, [call, open]);
  useEffect(() => () => call.dismiss(), [call]);

  // Follows the answer, unless the reader has scrolled up.
  const scrollToEnd = () => {
    const element = list.current;
    if (element && followEnd.current) element.scrollTop = element.scrollHeight;
  };
  useLayoutEffect(scrollToEnd, [messages, open]);

  // A picture takes its place only once it has loaded.
  useEffect(() => {
    const element = list.current;
    element?.addEventListener('load', scrollToEnd, true);
    return () => element?.removeEventListener('load', scrollToEnd, true);
  }, []);

  return (
    <div class="window" role="dialog" aria-label={bot.name} hidden={!open}>
      <header>
        <h2>{bot.name}</h2>
        {canCall() && phase === 'idle' && (
          <button
            type="button"
            aria-label={texts.call}
            title={texts.call}
            onClick={() => {
              session.stop();
              void call.start();
            }}
          >
            <Icon name="phone" />
          </button>
        )}
        {messages.length > 0 && (
          <button
            type="button"
            aria-label={texts.clear}
            title={texts.clear}
            onClick={() => session.clear()}
          >
            <Icon name="restart" />
          </button>
        )}
        <button
          type="button"
          aria-label={texts.closeChat}
          title={texts.closeChat}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div
        ref={list}
        class="messages"
        role="log"
        aria-label={texts.messages}
        // Scrolling by keyboard needs the list to take focus.
        tabIndex={0}
        onScroll={({ currentTarget: e }) => {
          if (!open) return;
          followEnd.current =
            e.scrollHeight - e.scrollTop - e.clientHeight < 48;
        }}
      >
        <Message
          texts={texts}
          message={{
            id: 'welcome',
            role: 'assistant',
            content: bot.welcomeMessage,
          }}
        />
        <PictureActions.Provider value={pictureActions}>
          {messages.map((message, i) => (
            <Message
              key={message.id}
              texts={texts}
              message={message}
              onRetry={
                i === messages.length - 1
                  ? () => void session.retry()
                  : undefined
              }
              onRate={(value) => void session.rate(message.id, value)}
              actions={message.actions?.map((action) => (
                <Action
                  action={action}
                  done={message.actionDone === true}
                  code={message.actionCode}
                  replaced={message.actionReplaced}
                  texts={texts}
                  conversationId={session.conversationId}
                  sendLead={api.sendLead}
                  onDone={(code) => session.markActionDone(message.id, code)}
                />
              ))}
            />
          ))}
        </PictureActions.Provider>
      </div>
      {phase !== 'idle' ? (
        <CallPanel call={call} texts={texts} />
      ) : (
        <ChatInput
          open={open}
          api={api}
          texts={texts}
          streaming={session.streaming}
          onStop={() => session.stop()}
          onSend={(text, image) => {
            followEnd.current = true;
            void session.send(text, image);
          }}
        />
      )}
    </div>
  );
}

/** Pages without HTTPS have no microphone, and old browsers no audio thread. */
function canCall(): boolean {
  return (
    'mediaDevices' in navigator &&
    'AudioWorkletNode' in globalThis &&
    'WebSocket' in globalThis
  );
}
