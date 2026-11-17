/**
 * Home-screen greetings, picked by the visitor's local time of day and,
 * when known, addressed by first name. Computed in the browser (never on the
 * server, whose clock and timezone differ).
 *
 * Each entry is [without a name, with a name]; `{name}` is replaced.
 */
const GREETINGS = {
  morning: [
    ['Good morning', 'Good morning, {name}'],
    ['Morning! What are we looking up?', 'Morning, {name}! What are we looking up?'],
    ['Fresh start. What do you want to know?', 'Fresh start, {name}. What do you want to know?'],
    ['Coffee first, then answers?', 'Coffee first, {name}? Then answers'],
  ],
  afternoon: [
    ['Good afternoon', 'Good afternoon, {name}'],
    ['What can I find for you?', 'What can I find for you, {name}?'],
    ['Afternoon. What’s on your mind?', 'Afternoon, {name}. What’s on your mind?'],
    ['Let’s dig into your docs', 'Let’s dig into your docs, {name}'],
  ],
  evening: [
    ['Good evening', 'Good evening, {name}'],
    ['Evening. What do you want to know?', 'Evening, {name}. What do you want to know?'],
    ['Winding down or digging in?', 'Winding down or digging in, {name}?'],
    ['What can I look up for you tonight?', 'What can I look up for you tonight, {name}?'],
  ],
  night: [
    ['Burning the midnight oil?', 'Burning the midnight oil, {name}?'],
    ['Late-night research?', 'Late-night research, {name}?'],
    ['Still up? Ask away', 'Still up, {name}? Ask away'],
    ['Quiet hours, good questions', 'Quiet hours, good questions, {name}'],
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
export function pickGreeting(
  options: { name?: string | null; date?: Date; random?: () => number } = {},
): string {
  const { name, date = new Date(), random = Math.random } = options;
  const pool = GREETINGS[dayPart(date.getHours())];
  const [plain, named] = pool[Math.floor(random() * pool.length)]!;
  return name ? named.replace('{name}', name) : plain;
}
