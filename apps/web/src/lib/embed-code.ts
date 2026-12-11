import { API_URL } from './config';

/** The line that puts the chat on a website. The demo page runs the same line. */
export const embedCode = (botId: string) =>
  `<script src="${API_URL}/asko-widget.js" data-bot-id="${botId}" async></script>`;
