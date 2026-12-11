/**
 * The shop's own welcome message tells which language its visitors use. The
 * `lang` of the page does not: many Bangla sites leave it at English.
 */
export function isBangla(text: string): boolean {
  return /\p{Script=Bengali}/u.test(text);
}

// Frequent words that the other language does not have. "taka" and product words
// are in both, so they say nothing.
const ENGLISH = new Set(
  'the is are do does did you your i my me we it its this that how what which when where who can could will would should have has any and or of for with from much many please want need'.split(
    ' ',
  ),
);
const BANGLA_IN_LATIN = new Set(
  'ace ache achhe asche ase nai nei koto koyta koyti koy dam daam ki kii kobe kothay kothai hobe hbe lagbe lage dite diben dibo dile nite nibo nebo nile parbo parben parbe jabe chai ta tar ti er ar ami amar amake amra apni apnar apnader apnara tumi tomar vai bhai apu kon kono konta din por pore dhakar vitore bhitore baire ferot jonno kore korbo korte koren korben egula eta etar ota eita oita seta valo bhalo sada sadata lal lalta nil nilta kalo kalota sobuj holud dekhan dekhao chobi bolen bolun kemon thik na ekta duita sob soho'.split(
    ' ',
  ),
);

/**
 * The language of a message, or nothing when the words do not show it, such as
 * "hello". Knows Bangla in Latin letters too: "dam koto".
 */
export function messageLanguage(
  message: string,
): 'Bangla' | 'English' | undefined {
  if (isBangla(message)) return 'Bangla';
  const words = message.toLowerCase().match(/[a-z]+/g) ?? [];
  const bangla = words.filter((word) => BANGLA_IN_LATIN.has(word)).length;
  const english = words.filter((word) => ENGLISH.has(word)).length;
  if (bangla === english) return undefined;
  return bangla > english ? 'Bangla' : 'English';
}
