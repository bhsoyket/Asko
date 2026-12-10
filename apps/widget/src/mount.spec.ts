import { expect, it } from 'vitest';
import { mountWidget } from './mount';

it('renders the bubble inside a shadow root, not the page', () => {
  const host = mountWidget('bot-1');
  expect(host.shadowRoot?.querySelector('button')).not.toBeNull();
  expect(document.querySelector('button')).toBeNull();
});
