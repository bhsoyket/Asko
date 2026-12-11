/** Months start at midnight in Bangladesh, where the shops are. */
const TIME_ZONE = 'Asia/Dhaka';

/** Such as 2026-12. */
export function currentMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}`;
}

/** 2026-12 gives 2027-01-01. */
export function firstDayAfter(month: string): string {
  const [year, number] = month.split('-').map(Number);
  // Months count from 0 here, so the number is already that of the next month.
  return new Date(Date.UTC(year!, number, 1)).toISOString().slice(0, 10);
}

/** 2027-01-01 gives "1 January". */
export function dayAndMonth(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(new Date(date));
}
