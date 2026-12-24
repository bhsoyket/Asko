import { render } from 'preact';
import { expect, it } from 'vitest';
import { Markdown, PictureActions } from './markdown';

function html(text: string): string {
  const root = document.createElement('div');
  render(<Markdown text={text} />, root);
  return root.innerHTML;
}

it('renders what answers are made of', () => {
  expect(html('**দাম:** 1450 টাকা')).toBe(
    '<p><strong>দাম:</strong> 1450 টাকা</p>',
  );
  expect(html('এক  \nদুই\nতিন\n\nচার')).toBe('<p>এক<br>দুই তিন</p><p>চার</p>');
  expect(html('### Shoes\n* a *b*\n  - inner\n* c')).toBe(
    '<p><strong>Shoes</strong></p><ul><li><p>a <em>b</em></p><ul><li><p>inner</p></li></ul></li><li><p>c</p></li></ul>',
  );
  expect(html('Sizes:\n2. x\n\n3. y')).toBe(
    '<p>Sizes:</p><ol start="2"><li><p>x</p></li><li><p>y</p></li></ol>',
  );
  expect(html('| A | B |\n|---|:-:|\n| 1 | **2** |\nend')).toBe(
    '<div class="table"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><strong>2</strong></td></tr></tbody></table></div><p>end</p>',
  );
  expect(html('SB\\_068 `x*y` snake_case_name 5 * 3 * 2')).toBe(
    '<p>SB_068 <code>x*y</code> snake_case_name 5 * 3 * 2</p>',
  );
});

it('shows pictures and links, also bare ones', () => {
  expect(html('![Blue Shoe](http://x.test/api/images/a/b)')).toBe(
    '<p><span class="picture"><img src="http://x.test/api/images/a/b" alt="Blue Shoe"><span>Blue Shoe</span></span></p>',
  );
  const attributes = 'target="_blank" rel="noopener noreferrer nofollow"';
  expect(html('[shop](https://a.test) https://b.test/x.')).toBe(
    `<p><a href="https://a.test" ${attributes}>shop</a> <a href="https://b.test/x" ${attributes}>https://b.test/x</a>.</p>`,
  );
});

it('puts an order button on product pictures when the widget takes orders', () => {
  const root = document.createElement('div');
  const ordered: string[] = [];
  render(
    <PictureActions.Provider
      value={{ label: 'Order', onOrder: (p) => ordered.push(p) }}
    >
      <Markdown text="![Blue Shoe](https://x.test/a.png) ![](https://x.test/b.png)" />
    </PictureActions.Provider>,
    root,
  );
  const buttons = root.querySelectorAll('button');
  expect(buttons).toHaveLength(1);
  buttons[0]?.click();
  expect(ordered).toEqual(['Blue Shoe']);
});

it('never makes elements or script addresses from an untrusted answer', () => {
  const out = html(
    '<img src=x onerror=alert(1)> [a](javascript:alert) ![b](data:text/html,x) <script>1</script>',
  );
  const root = document.createElement('div');
  root.innerHTML = out;
  expect(root.querySelector('img, a, script')).toBeNull();
  expect(root.textContent).toContain('<script>1</script>');
});

it('copes with unfinished and odd text', () => {
  for (const text of [
    '',
    '**',
    '```',
    '```js\nx',
    '|',
    '- ',
    '| a |\n|',
    '[a](',
  ]) {
    expect(() => html(text)).not.toThrow();
  }
  const started = performance.now();
  html(`${'*a '.repeat(3_000)}\n${'['.repeat(5_000)}\n${'|-'.repeat(3_000)}`);
  expect(performance.now() - started).toBeLessThan(1_000);
});
