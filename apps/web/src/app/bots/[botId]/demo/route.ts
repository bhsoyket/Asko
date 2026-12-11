import { botIdSchema } from '@asko/shared';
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

// The text states no facts such as prices, because the bot knows only its sources.
const page = (botId: string) => `<!doctype html>
<html lang="bn">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>নমুনা ওয়েবসাইট | Asko</title>
    <style>
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        background: #faf7f2;
        color: #2b2118;
        font:
          17px/1.6 'Hind Siliguri',
          'Noto Sans Bengali',
          system-ui,
          sans-serif;
      }
      header,
      main,
      footer {
        max-width: 1080px;
        margin: 0 auto;
        padding: 20px 24px;
      }
      header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .logo {
        font-size: 24px;
        font-weight: 700;
      }
      nav {
        display: flex;
        gap: 20px;
      }
      a {
        color: #7a3b12;
      }
      .hero {
        padding: 48px 32px;
        border-radius: 20px;
        background: #f0dfc8;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 36px;
        line-height: 1.3;
      }
      .products {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 20px;
        margin: 16px 0 40px;
        padding: 0;
        list-style: none;
      }
      .products li {
        padding: 16px;
        border: 1px solid #e6d9c6;
        border-radius: 16px;
        background: #fff;
      }
      .picture {
        display: grid;
        place-items: center;
        height: 130px;
        margin-bottom: 12px;
        border-radius: 10px;
        font-size: 56px;
      }
      h3 {
        margin: 0;
        font-size: 18px;
      }
      .products p {
        margin: 4px 0 0;
      }
    </style>
  </head>
  <body>
    <header>
      <span class="logo">নমুনা ওয়েবসাইট</span>
      <nav>
        <a href="#products">পণ্য</a>
        <a href="#about">আমাদের কথা</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <h1>আপনার ওয়েবসাইটে চ্যাটটা এমন দেখাবে</h1>
        <p>
          নিচে ডান কোণার গোল বোতামে চাপ দিয়ে প্রশ্ন করুন। বট উত্তর দেয়
          ড্যাশবোর্ডে দেওয়া সোর্স থেকে, এই পেজের লেখা থেকে নয়।
        </p>
      </section>

      <h2 id="products">পণ্য</h2>
      <ul class="products">
        <li>
          <div class="picture" style="background: #dbe7fb">🎁</div>
          <h3>নমুনা পণ্য ১</h3>
          <p>এখানে আপনার পণ্যের কথা থাকবে।</p>
        </li>
        <li>
          <div class="picture" style="background: #eeeeee">📦</div>
          <h3>নমুনা পণ্য ২</h3>
          <p>এখানে আপনার পণ্যের কথা থাকবে।</p>
        </li>
        <li>
          <div class="picture" style="background: #f3e3cf">🛍️</div>
          <h3>নমুনা পণ্য ৩</h3>
          <p>এখানে আপনার পণ্যের কথা থাকবে।</p>
        </li>
        <li>
          <div class="picture" style="background: #dcefdc">🧺</div>
          <h3>নমুনা পণ্য ৪</h3>
          <p>এখানে আপনার পণ্যের কথা থাকবে।</p>
        </li>
      </ul>

      <h2 id="about">আমাদের কথা</h2>
      <p>এখানে আপনার ব্যবসার পরিচয় থাকবে।</p>
    </main>

    <footer>নমুনা ওয়েবসাইট, শুধু চ্যাট পরীক্ষার জন্য।</footer>

    <!-- The line from the "Embed code" tab. This is all a website needs. -->
    ${embedCode(botId)}
  </body>
</html>
`;
