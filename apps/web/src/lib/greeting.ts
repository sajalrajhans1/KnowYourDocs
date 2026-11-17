/**
 * Home-screen greetings, picked by the visitor's local time of day. Computed in
 * the browser (never on the server, whose clock and timezone differ).
 */
const GREETINGS = {
  morning: [
    'Good morning',
    'Morning! What are we looking up?',
    'Fresh start. What do you want to know?',
    'Coffee first, then answers?',
  ],
  afternoon: [
    'Good afternoon',
    'What can I find for you?',
    'Afternoon. What’s on your mind?',
    'Let’s dig into your docs',
  ],
  evening: [
    'Good evening',
    'Evening. What do you want to know?',
    'Winding down or digging in?',
    'What can I look up for you tonight?',
  ],
  night: [
    'Burning the midnight oil?',
    'Late-night research?',
    'Still up? Ask away',
    'Quiet hours, good questions',
  ],
} as const;

export type DayPart = keyof typeof GREETINGS;

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

/** A greeting for the given time; `random` is injectable for tests. */
export function pickGreeting(date = new Date(), random = Math.random): string {
  const pool = GREETINGS[dayPart(date.getHours())];
  return pool[Math.floor(random() * pool.length)]!;
}
