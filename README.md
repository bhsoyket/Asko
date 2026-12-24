# Asko

A multimodal RAG support chatbot for businesses. An owner uploads documents and
product photos, and then adds the chat to their own website with one `<script>` line.
The bot understands text, photos and voice, and can show product photos in its answers.

## Features

- **Knowledge from many sources:** PDF, Word, Excel and CSV files, photos, pasted
  text and websites. Photos are described by the AI, so a question can find them.
- **Answers with photos:** a matching product photo is shown with the answer.
- **Voice:** visitors can speak their question, or call the bot and talk.
- **Orders:** when a visitor wants to buy, the bot shows a form for name, phone,
  address and product. Orders are listed in the dashboard, emailed to the owner and
  can be downloaded as CSV.
- **A person to talk to:** the bot gives the shop's WhatsApp number, or takes the
  visitor's number for a call back.
- **Inbox and insights:** every chat and call, the questions the bot could not
  answer, 👍/👎 on answers, and questions by day and hour.
- **Order and stock API:** the bot can ask the shop's own system (see below).
- **Several bots per account**, each with its own knowledge, look and settings.
- **Website list:** a bot can be limited to the owner's own websites. The dashboard
  shows every site that uses a bot.
- **Limits:** messages per visitor, and a monthly quota for each account.
- **Accounts:** sign up, email confirmation and password reset.

## Stack

A pnpm workspace in TypeScript.

```
apps/api/         NestJS: ingestion, search, chat streaming, accounts
apps/web/         Next.js (App Router) + Tailwind: the dashboard
apps/widget/      Preact + Vite: one asko-widget.js file, in a Shadow DOM
packages/shared/  zod schemas and types that all three apps use
```

- PostgreSQL with pgvector, through Drizzle ORM
- Google Gemini (`@google/genai`) for answers, embeddings, photos and speech
- Cloudflare R2 for uploads on a server, the local disk in development
- Resend for emails

## Getting started

You need Node 26 (`nvm use`), pnpm and Docker.

```sh
pnpm install
docker compose up -d                       # Postgres + pgvector on localhost:5433
cp apps/api/.env.example apps/api/.env     # then add your GEMINI_API_KEY
cp apps/web/.env.example apps/web/.env
pnpm db:migrate                            # migrations, and a first bot
pnpm dev
```

- Dashboard: http://localhost:3000
- API: http://localhost:4000
- Widget test page: http://localhost:3001

Without `RESEND_API_KEY`, emails (such as the confirmation link) are printed in the
API's terminal.

## Commands

| Command                        | What it does                                               |
| ------------------------------ | ---------------------------------------------------------- |
| `pnpm dev`                     | API, dashboard and widget, with reload                     |
| `pnpm build`                   | Builds everything                                          |
| `pnpm build:widget`            | Builds `asko-widget.js`, which the API serves              |
| `pnpm test`                    | All tests. Needs the database from `docker compose`        |
| `pnpm typecheck && pnpm lint`  | Types, lint and formatting                                 |
| `pnpm format`                  | Fixes formatting                                           |
| `pnpm db:migrate`              | Applies migrations. Safe to run again                      |
| `pnpm db:generate --name x`    | A new migration after a change to `schema.ts`              |
| `pnpm user:password <email>`   | Sets a password by hand                                    |
| `pnpm eval search\|answers`    | Measures search and answers with the real Gemini API       |

Tests create their own `asko_test` database each run and never touch `asko`.

## Configuration

The API reads `apps/api/.env`. Real environment variables win over it. Every setting
is explained in [apps/api/.env.example](apps/api/.env.example). The main ones:

| Variable                                    | Purpose                                                          |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`                              | Postgres with pgvector                                           |
| `DATABASE_CA_CERT`                          | Certificate authority of a remote database. Default: Supabase's  |
| `GEMINI_API_KEY`                            | Google Gemini                                                    |
| `API_PUBLIC_URL`, `WEB_ORIGIN`              | Where the API and the dashboard are reached                      |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare R2 for uploads. Needed on https |
| `RESEND_API_KEY`, `MAIL_FROM`               | Emails. Needed on https                                          |
| `TRUST_PROXY_HOPS`                          | Proxies in front of the API, for the visitor limits             |
| `MONTHLY_MESSAGES`, `MONTHLY_CHUNKS`, `MAX_BOTS` | Limits for each account                                     |

The dashboard needs `NEXT_PUBLIC_API_URL` (see `apps/web/.env.example`).

Security notes:

- A database other than localhost is reached only over TLS, checked against
  `DATABASE_CA_CERT`.
- Every bot's files are kept in its own folder (`bots/<botId>/…`), and storage refuses
  a key from another bot's folder.
- The dashboard and the API must share a site (for example `app.example.com` and
  `api.example.com`), because the login cookie is `SameSite=Lax`.

## Deploying to Render

[render.yaml](render.yaml) describes both services, on Render's free plan. In Render:
**New > Blueprint**, choose this repository, and fill in the secret values it asks for
(`DATABASE_URL`, `GEMINI_API_KEY`, the R2 keys and `RESEND_API_KEY`). Every push to
`main` deploys again, and the API runs its migrations when it starts.

On two `onrender.com` addresses, the dashboard passes its calls to the API
(`NEXT_PUBLIC_API_THROUGH_DASHBOARD=true`), so the login works without a shared domain.
Free services sleep after 15 minutes without visitors, and the first request then takes
about a minute.

## Adding the chat to a website

The dashboard's **Embed code** tab gives the line for each bot:

```html
<script src="https://api.example.com/asko-widget.js" data-bot-id="…" async></script>
```

## Order and stock API

With an API address in **Bot settings**, the bot asks the shop's own server when a
visitor asks about stock or the status of an order, booking or test report
(`orderId` then holds whichever number the visitor gave). Without one, it says it does
not know this right now and offers to have someone get in touch.

Asko sends a `POST` with a JSON body. Only the fields the visitor gave are sent:

```json
{ "type": "stock", "product": "Peshawari Chappal", "size": "42", "colour": "black" }
{ "type": "order_status", "orderId": "1042", "phone": "01712345678" }
```

Headers:

- `x-asko-bot`: the bot's id.
- `x-asko-signature`: `sha256=` followed by the hex HMAC-SHA256 of the raw body,
  keyed with the secret shown in Bot settings. Refuse requests that do not match.

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

function fromAsko(rawBody, header, secret) {
  const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  return header?.length === expected.length &&
    timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}
```

Answer with status 200 and `{"answer": "…"}` (plain text works too), a short text
that the bot rewords for the visitor. The address must use HTTPS on the default
port. Answers must come within 8 seconds and be under 64 KB; redirects are not
followed. Anything else counts as no answer.

## Changing the embedding model

Vectors from two models cannot be compared, and when their size is the same the
database does not complain: search just returns wrong results. So the API does not
start when `GEMINI_EMBEDDING_MODEL` differs from the model of the stored chunks.

To change it while the chat keeps working:

1. Add a second, nullable vector column with its own HNSW index. Search stays on the
   old one.
2. Save new chunks with vectors from both models.
3. Embed the `content` of the old chunks with the new model, in batches that can be
   resumed.
4. Compare both columns with the same questions (`pnpm eval search`), and set the
   similarity limit again.
5. Move search, and the embedding of questions, to the new column and model.
6. Drop the old column.
