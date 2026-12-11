import { type Bot, textColorOn } from '@asko/shared';

/** The first letter of the bot's name on its colour. */
export function BotAvatar({ bot }: { bot: Pick<Bot, 'name' | 'themeColor'> }) {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full text-lg font-semibold"
      style={{ background: bot.themeColor, color: textColorOn(bot.themeColor) }}
    >
      {[...new Intl.Segmenter('bn').segment(bot.name)][0]?.segment}
    </span>
  );
}
