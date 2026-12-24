// How good are search and answers on a test shop? Uses the real Gemini API.
//   pnpm eval search                       only embeddings
//   pnpm eval answers [--repeat 2] [--only 'text|other text']
import { parseArgs } from 'node:util';
import { PatientAi } from './patient-ai.js';
import { ChatService } from '../src/chat/chat.service.js';
import { ConversationsService } from '../src/inbox/conversations.service.js';
import { LeadsService } from '../src/inbox/leads.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { OwnerApi } from '../src/inbox/owner-api.js';
import { ToolsService } from '../src/inbox/tools.service.js';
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
    // The eval sends no conversation id, so nothing is kept.
    const conversations = new ConversationsService(db, env);
    const leads = new LeadsService(
      db,
      env,
      new MailService(env),
      conversations,
    );
    const chat = new ChatService(
      ai,
      retrieval,
      conversations,
      new ToolsService(new OwnerApi(env), leads),
    );
    await checkAnswers(asked, bot, chat, Number(values.repeat));
  } else {
    await checkRetrieval(asked, bot.id, db, ai, retrieval);
  }
} finally {
  await db.close();
}
