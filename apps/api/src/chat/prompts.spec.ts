import { expect, it } from 'vitest';
import { answerPrompt } from './prompts.js';

it('answerPrompt gives the model numbers in one script, and URLs untouched', () => {
  const prompt = JSON.stringify(
    answerPrompt({
      ownerInstructions: '',
      history: [{ role: 'assistant', content: 'দাম ৩৪০০ টাকা' }],
      message: '২টা নিলে?',
      image: undefined,
      chunks: [
        {
          content: 'পাঞ্জাবি | ১,৪৫০ টাকা',
          images: [{ url: 'https://a.test/১.jpg', caption: '' }],
        },
      ],
    }).contents,
  );
  expect(prompt).toContain('দাম 3400 টাকা');
  expect(prompt).toContain('2টা নিলে?');
  expect(prompt).toContain('1,450 টাকা');
  expect(prompt).toContain('https://a.test/১.jpg');
});
