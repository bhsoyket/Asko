import { botIdSchema } from '@asko/shared';
import { API_URL } from '@/lib/config';
import { embedCode } from '@/lib/embed-code';

/**
 * A plain page outside React, like a customer's website. It needs no login, because
 * the widget on it is open to every visitor anyway.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/bots/[botId]/demo'>,
): Promise<Response> {
  // It goes into the HTML, so nothing but an id may pass.
  const botId = botIdSchema.safeParse((await params).botId);
  if (!botId.success) return new Response('Not found', { status: 404 });
  return new Response(page(botId.data), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

// Made-up text that suits any business, because the page serves every bot. Only the
// name and the colour come from the bot, filled in by the browser: the dashboard's
// address may always read them, whatever sites the bot is limited to.
const page = (botId: string) => `<!doctype html>
<html lang="bn">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>নমুনা ওয়েবসাইট | Asko</title>
    <style>
      :root {
        --brand: #1d4ed8;
        --on-brand: #ffffff;
        --soft: #eef2ff;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        background: #fafaf9;
        color: #1c1917;
        font:
          17px/1.65 'Hind Siliguri',
          'Noto Sans Bengali',
          system-ui,
          sans-serif;
      }
      .wrap {
        max-width: 1080px;
        margin: 0 auto;
        padding: 0 24px;
      }
      header {
        position: sticky;
        top: 0;
        z-index: 1;
        background: rgba(250, 250, 249, 0.92);
        backdrop-filter: blur(6px);
        border-bottom: 1px solid #e7e5e4;
      }
      header .wrap {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-top: 14px;
        padding-bottom: 14px;
      }
      .logo {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 21px;
        font-weight: 700;
      }
      .mark {
        display: grid;
        place-items: center;
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: var(--brand);
        color: var(--on-brand);
      }
      nav {
        display: flex;
        gap: 22px;
      }
      nav a {
        color: #44403c;
        text-decoration: none;
      }
      nav a:hover {
        color: var(--brand);
      }
      .hero {
        padding: 72px 0 64px;
        background: linear-gradient(180deg, var(--soft), #fafaf9);
      }
      .hero .wrap {
        display: grid;
        grid-template-columns: 1.2fr 1fr;
        gap: 40px;
        align-items: center;
      }
      h1 {
        margin: 0 0 14px;
        font-size: 42px;
        line-height: 1.25;
      }
      .lead {
        margin: 0 0 26px;
        color: #57534e;
        font-size: 19px;
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .btn {
        display: inline-block;
        padding: 11px 20px;
        border-radius: 12px;
        background: var(--brand);
        color: var(--on-brand);
        font-weight: 600;
        text-decoration: none;
      }
      .btn.light {
        border: 1px solid #d6d3d1;
        background: #fff;
        color: #1c1917;
      }
      .card-hero {
        padding: 28px;
        border-radius: 24px;
        background: #fff;
        box-shadow: 0 20px 50px -24px rgba(0, 0, 0, 0.25);
      }
      .card-hero h3 {
        margin: 0 0 12px;
        font-size: 18px;
      }
      .hours {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .hours li {
        display: flex;
        justify-content: space-between;
        padding: 8px 0;
        border-bottom: 1px dashed #e7e5e4;
      }
      .hours li:last-child {
        border: 0;
      }
      section.block {
        padding: 56px 0;
      }
      h2 {
        margin: 0 0 8px;
        font-size: 30px;
      }
      .muted {
        margin: 0 0 28px;
        color: #57534e;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
        gap: 20px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .grid li {
        padding: 22px;
        border: 1px solid #e7e5e4;
        border-radius: 18px;
        background: #fff;
      }
      .icon {
        display: grid;
        place-items: center;
        width: 46px;
        height: 46px;
        margin-bottom: 12px;
        border-radius: 14px;
        background: var(--soft);
        font-size: 24px;
      }
      h3 {
        margin: 0 0 4px;
        font-size: 18px;
      }
      .grid p {
        margin: 0;
        color: #57534e;
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 16px;
        padding: 28px;
        border-radius: 22px;
        background: var(--brand);
        color: var(--on-brand);
        text-align: center;
      }
      .stats strong {
        display: block;
        font-size: 30px;
      }
      blockquote {
        margin: 0;
      }
      .who {
        margin-top: 12px;
        color: #78716c;
        font-size: 15px;
      }
      .contact {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
        gap: 20px;
      }
      footer {
        padding: 28px 0 110px;
        border-top: 1px solid #e7e5e4;
        color: #78716c;
        font-size: 15px;
        text-align: center;
      }
      .try {
        position: fixed;
        right: 96px;
        bottom: 34px;
        padding: 8px 14px;
        border-radius: 999px;
        background: #fff;
        box-shadow: 0 6px 20px -8px rgba(0, 0, 0, 0.35);
        font-size: 15px;
        font-weight: 600;
      }
      @media (max-width: 760px) {
        .hero .wrap {
          grid-template-columns: 1fr;
        }
        h1 {
          font-size: 32px;
        }
        .stats {
          grid-template-columns: repeat(2, 1fr);
        }
        nav,
        .try {
          display: none;
        }
      }
    </style>
  </head>
  <body>
    <header>
      <div class="wrap">
        <span class="logo"
          ><span class="mark" data-initial>A</span
          ><span data-name>আপনার প্রতিষ্ঠান</span></span
        >
        <nav>
          <a href="#services">সেবাসমূহ</a>
          <a href="#why">কেন আমরা</a>
          <a href="#contact">যোগাযোগ</a>
        </nav>
      </div>
    </header>

    <main>
      <section class="hero">
        <div class="wrap">
          <div>
            <h1><span data-name>আপনার প্রতিষ্ঠান</span>-এ স্বাগতম</h1>
            <p class="lead">
              মানসম্মত সেবা, ন্যায্য দাম আর আন্তরিক ব্যবহার — আপনার প্রয়োজনে
              আমরা আছি সবসময়। যেকোনো প্রশ্ন থাকলে নিচের চ্যাটে জিজ্ঞেস করুন,
              সাথে সাথে উত্তর পাবেন।
            </p>
            <div class="buttons">
              <a class="btn" href="#services">আমাদের সেবা দেখুন</a>
              <a class="btn light" href="#contact">যোগাযোগ করুন</a>
            </div>
          </div>
          <div class="card-hero">
            <h3>খোলার সময়</h3>
            <ul class="hours">
              <li><span>শনি – বৃহস্পতি</span><span>সকাল ৯টা – রাত ৯টা</span></li>
              <li><span>শুক্রবার</span><span>বিকেল ৩টা – রাত ৯টা</span></li>
              <li><span>অনলাইন চ্যাট</span><span>২৪ ঘণ্টা</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section class="block" id="services">
        <div class="wrap">
          <h2>আমাদের সেবাসমূহ</h2>
          <p class="muted">আপনার প্রয়োজন অনুযায়ী সব ধরনের সহায়তা এক জায়গায়।</p>
          <ul class="grid">
            <li>
              <div class="icon">⭐</div>
              <h3>মানসম্মত সেবা</h3>
              <p>প্রতিটি কাজে যত্ন আর মান নিশ্চিত করি।</p>
            </li>
            <li>
              <div class="icon">⚡</div>
              <h3>দ্রুত সাড়া</h3>
              <p>প্রশ্ন বা অনুরোধে দেরি নয়, সাথে সাথে উত্তর।</p>
            </li>
            <li>
              <div class="icon">💳</div>
              <h3>সহজ পেমেন্ট</h3>
              <p>ক্যাশ, কার্ড বা মোবাইল ব্যাংকিং — যেভাবে সুবিধা।</p>
            </li>
            <li>
              <div class="icon">🤝</div>
              <h3>সবসময় পাশে</h3>
              <p>সেবা নেওয়ার পরেও যেকোনো প্রয়োজনে পাশে আছি।</p>
            </li>
          </ul>
        </div>
      </section>

      <section class="block" id="why">
        <div class="wrap">
          <div class="stats">
            <div><strong>১০+</strong>বছরের অভিজ্ঞতা</div>
            <div><strong>৫,০০০+</strong>সন্তুষ্ট গ্রাহক</div>
            <div><strong>২৪/৭</strong>অনলাইন সহায়তা</div>
            <div><strong>৪.৮★</strong>গ্রাহকের রেটিং</div>
          </div>
        </div>
      </section>

      <section class="block">
        <div class="wrap">
          <h2>গ্রাহকেরা যা বলেন</h2>
          <p class="muted">আমাদের সবচেয়ে বড় পাওয়া গ্রাহকের আস্থা।</p>
          <ul class="grid">
            <li>
              <blockquote>
                “প্রশ্ন করার সাথে সাথে চ্যাটে উত্তর পেয়েছি, ফোন করার দরকারই
                হয়নি।”
              </blockquote>
              <p class="who">— একজন গ্রাহক</p>
            </li>
            <li>
              <blockquote>
                “ব্যবহার খুব আন্তরিক, আর সব তথ্য পরিষ্কারভাবে জানিয়েছে।”
              </blockquote>
              <p class="who">— একজন গ্রাহক</p>
            </li>
            <li>
              <blockquote>
                “রাতেও চ্যাটে সাহায্য পেয়েছি, খুবই কাজের।”
              </blockquote>
              <p class="who">— একজন গ্রাহক</p>
            </li>
          </ul>
        </div>
      </section>

      <section class="block" id="contact">
        <div class="wrap">
          <h2>যোগাযোগ</h2>
          <p class="muted">সরাসরি আসুন, ফোন করুন বা চ্যাটে লিখুন।</p>
          <div class="contact">
            <ul class="grid" style="grid-column: 1 / -1">
              <li>
                <div class="icon">📍</div>
                <h3>ঠিকানা</h3>
                <p>বাড়ি ০০, রোড ০০, ঢাকা</p>
              </li>
              <li>
                <div class="icon">📞</div>
                <h3>ফোন</h3>
                <p>০১৭০০-০০০০০০</p>
              </li>
              <li>
                <div class="icon">💬</div>
                <h3>চ্যাট</h3>
                <p>ডান কোণের বোতামে চাপ দিন</p>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </main>

    <footer>
      <div class="wrap">
        এটি একটি নমুনা ওয়েবসাইট, শুধু চ্যাট পরীক্ষার জন্য। পেজের লেখাগুলো
        উদাহরণ; চ্যাটবট উত্তর দেয় ড্যাশবোর্ডে দেওয়া তথ্য থেকে।
      </div>
    </footer>

    <span class="try">প্রশ্ন করুন →</span>

    <script>
      // Only the name and colour of the bot; text goes in as text, never as HTML.
      fetch(${JSON.stringify(`${API_URL}/api/bots/${botId}/public`)})
        .then((r) => (r.ok ? r.json() : null))
        .then((bot) => {
          if (!bot) return;
          const name = String(bot.name || '').replace(/\\s*\\([^)]*\\)\\s*$/, '');
          if (name) {
            document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = name));
            document.querySelector('[data-initial]').textContent = [...name][0];
            document.title = name + ' | নমুনা ওয়েবসাইট';
          }
          const color = String(bot.themeColor || '');
          if (/^#[0-9a-f]{6}$/i.test(color)) {
            const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
            const dark = 0.299 * r + 0.587 * g + 0.114 * b < 160;
            const root = document.documentElement.style;
            root.setProperty('--brand', color);
            root.setProperty('--on-brand', dark ? '#ffffff' : '#111111');
            root.setProperty('--soft', color + '18');
          }
        })
        .catch(() => {});
    </script>

    <!-- The line from the "Embed code" tab. This is all a website needs. -->
    ${embedCode(botId)}
  </body>
</html>
`;
