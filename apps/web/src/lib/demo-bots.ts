/**
 * The example bots on the home page. Anyone may chat with them, like with any bot on
 * a website, so showing them needs no login.
 */
export interface DemoBot {
  id: string;
  name: string;
  kind: string;
  themeColor: string;
  about: string;
  /** What a visitor could ask, in the customers' own words. */
  questions: string[];
  /**
   * A short sample of what instructions look like, shown in place of the bot's
   * own, which stay private.
   */
  sampleInstructions: string;
}

export const DEMO_BOTS: DemoBot[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Asko Shoes',
    kind: 'E-commerce',
    themeColor: '#171A2B',
    about:
      'An online shoe shop. It answers on prices, sizes and delivery, checks stock and takes orders in the chat.',
    questions: [
      '৪২ সাইজের কালো স্নিকার আছে?',
      'ঢাকার বাইরে ডেলিভারি চার্জ কত?',
      'একজোড়া অর্ডার করতে চাই',
    ],
    sampleInstructions:
      'তুমি Asko Shoes-এর সহকারী। ভদ্রভাবে, ছোট করে উত্তর দেবে। দাম, সাইজ আর স্টক শুধু দেওয়া তালিকা থেকে বলবে। কেউ কিনতে চাইলে অর্ডার ফর্ম দেবে। জানা না থাকলে অনুমান করবে না, দোকানের নম্বর দেবে।',
  },
  {
    id: '34e16940-48b7-4055-b3c4-12a677a00908',
    name: 'Asko General Hospital',
    kind: 'Healthcare',
    themeColor: '#0F766E',
    about:
      'A hospital desk. It knows the doctors and their hours, test and medicine prices, books appointments and cabins and tells if a report is ready.',
    questions: [
      'কার্ডিওলজির ডাক্তার কবে বসেন?',
      'লিপিড প্রোফাইল টেস্টের দাম কত?',
      'রিপোর্ট নম্বর R-24103 রেডি হয়েছে?',
    ],
    sampleInstructions:
      'তুমি হাসপাতালের তথ্য ডেস্ক। ডাক্তারের সময়, টেস্ট আর ওষুধের দাম শুধু দেওয়া তথ্য থেকে বলবে। অ্যাপয়েন্টমেন্ট চাইলে বুকিং ফর্ম দেবে। কোনো রোগ নির্ণয় বা চিকিৎসার পরামর্শ দেবে না, ডাক্তার দেখাতে বলবে।',
  },
  {
    id: '193fc70e-ed7c-4820-9e8a-e810390d6238',
    name: 'Asko Technologies HR',
    kind: 'Office / HR',
    themeColor: '#6D28D9',
    about:
      'An HR desk for staff and new joiners. It knows the leave rules, office hours, meals, benefits, NOC and other office policies, and sends the rest to HR.',
    questions: [
      'অ্যানুয়াল লিভ কয়দিন, আবেদন কীভাবে করব?',
      'পাসপোর্টের জন্য NOC লাগবে',
      'দুপুরের খাবারের ব্যবস্থা কী?',
    ],
    sampleInstructions:
      'তুমি অফিসের HR সহকারী। ছুটি, অফিসের সময়, সুবিধা আর NOC নিয়ে শুধু নীতিমালা থেকে উত্তর দেবে। কারো ব্যক্তিগত তথ্য বলবে না, HR পোর্টাল দেখতে বলবে। নীতিমালায় না থাকলে HR-এর সাথে যোগাযোগ করতে বলবে।',
  },
];
