/**
 * The order and stock API of the sample hospital bot, with made-up reports, free beds
 * and pharmacy stock. It shows
 * owners what their own API answers. A real one must check x-asko-signature first;
 * this one has nothing to protect.
 */

interface Report {
  number: string;
  phone: string;
  patient: string;
  tests: string;
  ready: boolean;
  when: string;
}

const REPORTS: Report[] = [
  {
    number: 'R-24101',
    phone: '01711111111',
    patient: 'রহিম উদ্দিন',
    tests: 'CBC, Blood Sugar (Fasting)',
    ready: true,
    when: 'গতকাল সন্ধ্যা ৬টা',
  },
  {
    number: 'R-24102',
    phone: '01822222222',
    patient: 'নাসরিন আক্তার',
    tests: 'Ultrasonography (Whole Abdomen)',
    ready: true,
    when: 'আজ দুপুর ১২টা',
  },
  {
    number: 'R-24103',
    phone: '01933333333',
    patient: 'করিম হোসেন',
    tests: 'Lipid Profile, HbA1c',
    ready: false,
    when: 'আজ সন্ধ্যা ৭টা',
  },
  {
    number: 'R-24104',
    phone: '01544444444',
    patient: 'সুমাইয়া ইসলাম',
    tests: 'Thyroid (TSH), Vitamin D',
    ready: false,
    when: 'আগামীকাল বিকেল ৫টা',
  },
];

/** Free beds today, and medicines that ran out, as a hospital system would say. */
const BEDS: [RegExp, string][] = [
  [/icu/i, 'ICU: 1 bed free today.'],
  [/ccu/i, 'CCU: no bed free today. Next one expected tomorrow.'],
  [/nicu|নবজাতক/i, 'NICU: 2 beds free today.'],
  [/deluxe|ডিলাক্স/i, 'Deluxe cabin: 1 free today.'],
  [/single|সিঙ্গেল/i, 'Single cabin: 3 free today.'],
  [/semi|সেমি/i, 'Semi-private cabin: 4 beds free today.'],
  [/ward|ওয়ার্ড|general/i, 'General ward: 9 beds free today.'],
  [
    /cabin|কেবিন|bed|বেড|seat|সিট/i,
    'Free today: general ward 9 beds, semi-private cabin 4, single cabin 3, deluxe cabin 1, ICU 1, CCU 0, NICU 2.',
  ],
];
const OUT_OF_STOCK = [/insulin|ইনসুলিন/i, /glucometer|গ্লুকোমিটার/i];

function stockAnswer(product: string): string {
  const bed = BEDS.find(([pattern]) => pattern.test(product));
  if (bed) return bed[1];
  if (OUT_OF_STOCK.some((pattern) => pattern.test(product))) {
    return `${product}: out of stock in the pharmacy today. Expected again in 2 days.`;
  }
  return `${product}: in stock in the pharmacy today.`;
}

const digits = (value: unknown) =>
  typeof value === 'string' ? value.replace(/\D/g, '').slice(-11) : '';

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const field = (key: string): unknown =>
    body && typeof body === 'object' ? Reflect.get(body, key) : undefined;

  if (field('type') === 'stock') {
    const product = field('product');
    return Response.json({
      answer: stockAnswer(typeof product === 'string' ? product : ''),
    });
  }
  const number = digits(field('orderId'));
  const phone = digits(field('phone'));
  const found = REPORTS.filter(
    (r) =>
      (number && digits(r.number) === number) || (phone && r.phone === phone),
  );
  if (found.length === 0) {
    return Response.json({
      answer:
        number || phone
          ? 'No report with this number or phone. Ask the customer to check the number on their receipt.'
          : 'Ask for the report number on the receipt (such as R-24101) or the phone number given at registration.',
    });
  }
  return Response.json({
    answer: found
      .map((r) =>
        r.ready
          ? `Report ${r.number} (${r.patient}: ${r.tests}) is ready since ${r.when}. Collect it at the report counter on the ground floor, 8 am to 10 pm, with the receipt.`
          : `Report ${r.number} (${r.patient}: ${r.tests}) is not ready yet. It will be ready by ${r.when}.`,
      )
      .join('\n'),
  });
}
