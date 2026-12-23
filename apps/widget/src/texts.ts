import { isBangla, type SpeechLanguage } from '@asko/shared/browser';
import { HttpError } from './api';

const en = {
  speechLanguage: 'en-US' as SpeechLanguage,
  openChat: 'Open chat',
  closeChat: 'Close chat',
  clear: 'Start a new chat',
  messages: 'Messages',
  you: 'You: ',
  yourPhoto: 'Your photo',
  writing: 'Writing an answer',
  retry: 'Try again',
  busy: 'We are very busy right now. Please try again later.',
  tooMany:
    'Too many messages in a short time. Please try again in a little while.',
  closed: 'The chat is not available right now. Please contact us directly.',
  failed: 'The answer could not be completed. Please try again.',
  placeholder: 'Write your message',
  attach: 'Attach a photo',
  removePhoto: 'Remove the photo',
  badPhoto: 'This photo could not be read. Try a JPG or PNG file.',
  speak: 'Speak instead of typing',
  stopSpeaking: 'Stop recording',
  listening: 'Listening…',
  transcribing: 'Writing down what you said…',
  cancel: 'Cancel',
  micDenied: 'The microphone is blocked. Allow it in your browser settings.',
  micUnavailable: 'No microphone was found.',
  micFailed: 'Your voice could not be turned into text. Please try again.',
  micSilent: 'Nothing was heard. Please try again.',
  send: 'Send',
  stop: 'Stop the answer',
  call: 'Call us',
  callConnecting: 'Connecting…',
  callListening: 'Listening… go ahead',
  callSpeaking: 'Speaking…',
  callMuted: 'Muted',
  callEnded: 'The call has ended.',
  mute: 'Mute',
  unmute: 'Unmute',
  hangUp: 'End the call',
  callAgain: 'Call again',
  typeInstead: 'Type instead',
  callFailed: 'The call dropped. You can call again or type your question.',
  callUnavailable: 'Calls do not work here. Please type your question instead.',
};

export type Texts = typeof en;

const bn: Texts = {
  speechLanguage: 'bn-BD',
  openChat: 'চ্যাট খুলুন',
  closeChat: 'চ্যাট বন্ধ করুন',
  clear: 'নতুন চ্যাট শুরু করুন',
  messages: 'মেসেজ',
  you: 'আপনি: ',
  yourPhoto: 'আপনার ছবি',
  writing: 'উত্তর লেখা হচ্ছে',
  retry: 'আবার চেষ্টা করুন',
  busy: 'এই মুহূর্তে অনেক চাপ। একটু পরে আবার চেষ্টা করুন।',
  tooMany: 'অল্প সময়ে অনেক মেসেজ এসেছে। একটু পরে আবার চেষ্টা করুন।',
  closed: 'চ্যাটে এই মুহূর্তে উত্তর দেওয়া যাচ্ছে না। আমাদের সাথে সরাসরি যোগাযোগ করুন।',
  failed: 'উত্তরটা শেষ করা যায়নি। আবার চেষ্টা করুন।',
  placeholder: 'আপনার মেসেজ লিখুন',
  attach: 'ছবি দিন',
  removePhoto: 'ছবিটা বাদ দিন',
  badPhoto: 'ছবিটা খোলা যায়নি। JPG বা PNG ছবি দিয়ে দেখুন।',
  speak: 'লেখার বদলে মুখে বলুন',
  stopSpeaking: 'রেকর্ডিং থামান',
  listening: 'শুনছি…',
  transcribing: 'আপনার কথা লেখা হচ্ছে…',
  cancel: 'বাতিল',
  micDenied: 'মাইক বন্ধ করা আছে। ব্রাউজারের সেটিংস থেকে অনুমতি দিন।',
  micUnavailable: 'কোনো মাইক পাওয়া যায়নি।',
  micFailed: 'আপনার কথা লেখা যায়নি। আবার চেষ্টা করুন।',
  micSilent: 'কিছু শোনা যায়নি। আবার বলুন।',
  send: 'পাঠান',
  stop: 'উত্তর থামান',
  call: 'কল করুন',
  callConnecting: 'সংযোগ হচ্ছে…',
  callListening: 'শুনছি… বলুন',
  callSpeaking: 'বলছি…',
  callMuted: 'মিউট করা আছে',
  callEnded: 'কল শেষ হয়েছে।',
  mute: 'মিউট করুন',
  unmute: 'মিউট বন্ধ করুন',
  hangUp: 'কল কেটে দিন',
  callAgain: 'আবার কল করুন',
  typeInstead: 'লিখে জিজ্ঞেস করুন',
  callFailed: 'কলটা কেটে গেছে। আবার কল করুন বা লিখে জিজ্ঞেস করুন।',
  callUnavailable: 'এখানে কল করা যাচ্ছে না। লিখে জিজ্ঞেস করুন।',
};

export function textsFor(welcomeMessage: string): Texts {
  return isBangla(welcomeMessage) ? bn : en;
}

/** Why the API refused a message or a recording, when the visitor can know that. */
export function refusal(texts: Texts, cause: unknown): string | undefined {
  if (!(cause instanceof HttpError)) return undefined;
  if (cause.status === 429) return texts.tooMany;
  if (cause.status === 503) return texts.busy;
  // The shop has used up its messages, or has not confirmed its email yet.
  if (cause.status === 402 || cause.status === 403) return texts.closed;
  return undefined;
}
