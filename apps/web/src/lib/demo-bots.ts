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
  },
];
