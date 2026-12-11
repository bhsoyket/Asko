import { setTimeout as sleep } from 'node:timers/promises';
import { type Bot, isBangla } from '@asko/shared';
import type { ChatService } from '../src/chat/chat.service.js';
import type { Question } from './questions.js';

/** The free tier allows 15 calls a minute. */
const MS_PER_CALL = 4_500;

/** Never in an answer: Bangla digits, stiff words, and talk about how it works. */
const STYLE = /[০-৯]|উপলব্ধ|স্টক আউট|বর্তমানে|কনটেক্সট|\bcontext\b/iu;

/** The model has answered in Thai before. */
const OTHER_SCRIPT = /(?![\p{Script=Bengali}\p{Script=Latin}])\p{L}/u;
const isEnglish = (text: string) =>
  /\b(the|is|are|we|i|no|yes|it|you|not?|costs?)\b/i.test(text) &&
  !/টাকা|আছে|নেই/.test(text) &&
  !OTHER_SCRIPT.test(text);
/** Product names may be in English, sentences may not. */
const isBanglaAnswer = (text: string) =>
  isBangla(text) &&
  !/\b(the|is|are|costs?|for|BDT)\b/i.test(text) &&
  !OTHER_SCRIPT.test(text);

/** Asks the whole chain, as a visitor would. Uses the daily quota of the chat model. */
export async function checkAnswers(
  questions: Question[],
  bot: Bot,
  chat: ChatService,
  repeat: number,
): Promise<void> {
  let good = 0;
  let total = 0;
  const firstWord: number[] = [];

  for (const question of questions) {
    for (let i = 0; i < repeat; i++) {
      const calls = question.history ? 2 : 1;
      const pause = sleep(calls * MS_PER_CALL);
      const { text, ms } = await answer(question, bot, chat);
      const problems = judge(question, text);
      total++;
      firstWord.push(ms);
      if (problems.length === 0) good++;
      console.log(
        `${problems.length === 0 ? '✓' : `✗ (${problems.join(', ')})`} ${question.ask}\n    ${text.replace(/\s*\n\s*/g, ' / ')}`,
      );
      await pause;
    }
  }
  const median = firstWord.toSorted((a, b) => a - b)[firstWord.length >> 1];
  console.log(
    `\n${good} of ${total} good, first word after ${median} ms (median)`,
  );
}

function judge({ ask, must, mustNot }: Question, text: string): string[] {
  // Bangla in Latin letters has none of these words.
  const wantsEnglish = /\b(the|you|is|can|my|what|thank)\b/i.test(ask);
  const problems: string[] = [];
  if (!must.test(text)) problems.push('wrong or incomplete');
  if (mustNot?.test(text)) problems.push('says what it must not');
  if (STYLE.test(text)) problems.push('style');
  if (!(wantsEnglish ? isEnglish : isBanglaAnswer)(text)) {
    problems.push('language');
  }
  return problems;
}

async function answer(
  { ask, history = [] }: Question,
  bot: Bot,
  chat: ChatService,
): Promise<{ text: string; ms: number }> {
  for (let attempt = 1; ; attempt++) {
    const started = performance.now();
    let ms = 0;
    let text = '';
    let error: string | undefined;
    const events = chat.answer(
      bot,
      { botId: bot.id, message: ask, history },
      undefined,
      AbortSignal.timeout(60_000),
    );
    for await (const event of events) {
      if (event.type === 'token') {
        ms ||= Math.round(performance.now() - started);
        text += event.text;
      } else if (event.type === 'error') error = event.code;
    }
    // After a timeout there is no error, only nothing.
    if (!error && text) return { text: text.trim(), ms };
    if (attempt === 4) {
      throw new Error(`No answer to "${ask}": ${error ?? 'timeout'}`);
    }
    await sleep(20_000);
  }
}
