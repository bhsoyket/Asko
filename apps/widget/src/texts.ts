import { isBangla, type SpeechLanguage } from '@asko/shared/browser';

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
  failed: 'The answer could not be completed. Please try again.',
  placeholder: 'Write your message',
  attach: 'Attach a photo',
  removePhoto: 'Remove the photo',
  badPhoto: 'This photo could not be read. Try a JPG or PNG file.',
  speak: 'Speak instead of typing',
  stopSpeaking: 'Stop recording',
  listening: 'Listening…',
  languageYouSpeak: 'Language you speak',
  transcribing: 'Writing down what you said…',
  cancel: 'Cancel',
  micDenied: 'The microphone is blocked. Allow it in your browser settings.',
  micUnavailable: 'No microphone was found.',
  micFailed: 'Your voice could not be turned into text. Please try again.',
  micSilent: 'Nothing was heard. Please try again.',
  send: 'Send',
  stop: 'Stop the answer',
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
  failed: 'উত্তরটা শেষ করা যায়নি। আবার চেষ্টা করুন।',
  placeholder: 'আপনার মেসেজ লিখুন',
  attach: 'ছবি দিন',
  removePhoto: 'ছবিটা বাদ দিন',
  badPhoto: 'ছবিটা খোলা যায়নি। JPG বা PNG ছবি দিয়ে দেখুন।',
  speak: 'লেখার বদলে মুখে বলুন',
  stopSpeaking: 'রেকর্ডিং থামান',
  listening: 'শুনছি…',
  languageYouSpeak: 'কোন ভাষায় বলবেন',
  transcribing: 'আপনার কথা লেখা হচ্ছে…',
  cancel: 'বাতিল',
  micDenied: 'মাইক বন্ধ করা আছে। ব্রাউজারের সেটিংস থেকে অনুমতি দিন।',
  micUnavailable: 'কোনো মাইক পাওয়া যায়নি।',
  micFailed: 'আপনার কথা লেখা যায়নি। আবার চেষ্টা করুন।',
  micSilent: 'কিছু শোনা যায়নি। আবার বলুন।',
  send: 'পাঠান',
  stop: 'উত্তর থামান',
};

export function textsFor(welcomeMessage: string): Texts {
  return isBangla(welcomeMessage) ? bn : en;
}
