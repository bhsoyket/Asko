import { afterEach, expect, it, vi } from 'vitest';
import { addSpoken, Dictation, type DictationOptions } from './dictation.js';
import { MicrophoneError } from './speech-recorder.js';

class FakeRecognition extends EventTarget {
  static last: FakeRecognition;
  lang = '';
  continuous = false;
  interimResults = false;
  aborted = false;
  constructor() {
    super();
    FakeRecognition.last = this;
  }
  start() {}
  stop() {
    this.emit('end');
  }
  abort() {
    this.aborted = true;
    this.emit('end');
  }
  emit(type: string, values: object = {}) {
    this.dispatchEvent(Object.assign(new Event(type), values));
  }
  hear(...parts: string[]) {
    this.emit('result', { results: parts.map((p) => [{ transcript: p }]) });
  }
}

afterEach(() => vi.unstubAllGlobals());

function setup(options: Partial<DictationOptions> = {}) {
  const heard: string[] = [];
  const dictation = new Dictation({
    language: 'bn-BD',
    transcribe: async () => 'from the recording',
    onText: (text) => heard.push(text),
    describeError: (problem) => problem,
    record: async () => {
      const recorded = Promise.withResolvers<string | undefined>();
      return {
        audio: recorded.promise,
        stop: () => recorded.resolve('audio'),
        cancel: () => recorded.resolve(undefined),
      };
    },
    ...options,
  });
  return { dictation, heard };
}

function live(options?: Partial<DictationOptions>) {
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
  return setup(options);
}

it('writes while the visitor speaks', async () => {
  const { dictation, heard } = live();
  const done = dictation.start();
  expect(dictation.get().phase).toBe('idle');
  const recognition = FakeRecognition.last;
  expect(recognition).toMatchObject({ lang: 'bn-BD', interimResults: true });
  recognition.emit('start');
  expect(dictation.get()).toMatchObject({ phase: 'recording', live: true });
  recognition.hear('দাম', ' ক');
  expect(dictation.get().heard).toBe('দাম ক');
  recognition.hear('দাম কত');
  expect(heard).toEqual([]);
  dictation.stop();
  await done;
  expect(heard).toEqual(['দাম কত']);
  expect(dictation.get()).toMatchObject({ phase: 'idle', heard: '' });
});

it('keeps what was heard when the browser ends with an error', async () => {
  const { dictation, heard } = live();
  const done = dictation.start();
  FakeRecognition.last.emit('start');
  FakeRecognition.last.hear('দাম কত');
  FakeRecognition.last.emit('error', { error: 'network' });
  FakeRecognition.last.emit('end');
  await done;
  expect(heard).toEqual(['দাম কত']);
});

it('starts again in the other language', async () => {
  const { dictation, heard } = live();
  const first = dictation.start();
  const bangla = FakeRecognition.last;
  bangla.emit('start');
  bangla.hear('ইউ হ্যাভ');
  dictation.setLanguage('en-US');
  expect(bangla.aborted).toBe(true);
  await first;
  const english = FakeRecognition.last;
  expect(english.lang).toBe('en-US');
  english.emit('start');
  expect(dictation.get()).toMatchObject({ phase: 'recording', heard: '' });
  english.hear('do you have');
  dictation.stop();
  await vi.waitFor(() => expect(heard).toEqual(['do you have']));
});

it.each(['no recogniser', 'network', 'language-not-supported'])(
  'records instead: %s',
  async (problem) => {
    const { dictation, heard } = problem === 'no recogniser' ? setup() : live();
    const done = dictation.start();
    if (problem !== 'no recogniser') {
      FakeRecognition.last.emit('error', { error: problem });
      FakeRecognition.last.emit('end');
    }
    await vi.waitFor(() => expect(dictation.get().phase).toBe('recording'));
    expect(dictation.get().live).toBe(false);
    dictation.stop();
    await done;
    expect(heard).toEqual(['from the recording']);
  },
);

it('hands over nothing after cancel, even while asking for permission', async () => {
  for (const { dictation, heard } of [setup(), live()]) {
    const done = dictation.start();
    dictation.cancel();
    await done;
    expect(heard).toEqual([]);
    expect(dictation.get()).toMatchObject({ phase: 'idle', error: undefined });
  }
});

it('explains silence and a blocked microphone', async () => {
  const { dictation } = live();
  for (const [event, error] of [
    ['no-speech', 'silent'],
    ['not-allowed', 'denied'],
  ]) {
    const done = dictation.start();
    FakeRecognition.last.emit('error', { error: event });
    FakeRecognition.last.emit('end');
    await done;
    expect(dictation.get().error).toBe(error);
  }
  vi.unstubAllGlobals();
  const blocked = setup({
    record: async () => {
      throw new MicrophoneError('denied');
    },
  });
  await blocked.dictation.start();
  expect(blocked.dictation.get().error).toBe('denied');
});

it('puts the spoken words after the draft', () => {
  expect(addSpoken('', 'দাম কত', 10)).toBe('দাম কত');
  expect(addSpoken('আচ্ছা ', 'দাম কত', 20)).toBe('আচ্ছা দাম কত');
  expect(addSpoken('abc', 'def', 5)).toBe('abc d');
  expect(addSpoken('abc ', '', 5)).toBe('abc ');
});
