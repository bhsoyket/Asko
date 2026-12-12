// How good are search and answers on a test shop? Uses the real Gemini API.
//   pnpm eval search                       only embeddings
//   pnpm eval answers [--repeat 2] [--only 'text|other text']
import { parseArgs } from 'node:util';
import { PatientAi } from './patient-ai.js';
import { ChatService } from '../src/chat/chat.service.js';
import { RetrievalService } from '../src/chat/retrieval.service.js';
import { loadEnv } from '../src/config/env.js';
import { checkAnswers } from './answers.js';
import { loadKnowledge, openEvalDb } from './knowledge.js';
import { questions } from './questions.js';
import { checkRetrieval } from './retrieval.js';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    repeat: { type: 'string', default: '1' },
    only: { type: 'string', default: '' },
  },
});

const env = loadEnv();
const ai = new PatientAi(env);
const db = await openEvalDb(env);
try {
  const bot = await loadKnowledge(db, env, ai);
  const retrieval = new RetrievalService(db, env, ai);
  const asked = questions.filter((q) => new RegExp(values.only).test(q.ask));
  if (positionals[0] === 'answers') {
    console.log(`Model: ${env.GEMINI_CHAT_MODEL}\n`);
    const chat = new ChatService(ai, retrieval);
    await checkAnswers(asked, bot, chat, Number(values.repeat));
  } else {
    await checkRetrieval(asked, bot.id, db, ai, retrieval);
  }
} finally {
  await db.close();
}
