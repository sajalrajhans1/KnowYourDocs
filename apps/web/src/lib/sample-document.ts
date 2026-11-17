import { type CreateDocumentInput } from '@kb/shared';

/** One-click starter document for onboarding, with questions it can answer. */
export const SAMPLE_DOCUMENT: CreateDocumentInput = {
  title: 'Brightwave onboarding handbook',
  tags: ['sample', 'hr'],
  content: `# Welcome to Brightwave

Brightwave builds solar-powered water purifiers for rural schools. We have 64 employees across Pune, Nairobi and Lisbon.

## Your first week

- Day 1: laptop setup with IT (ask for Marco Silva) and a security briefing.
- Day 2: product deep-dive with the hardware team.
- Day 3 to 5: shadow a customer support shift and pick a starter ticket.

Your onboarding buddy is assigned by your manager and meets you daily for the first two weeks.

## Leave policy

Everyone gets 24 days of paid leave per year, plus 10 public holidays based on your office location. Unused leave can carry over, up to a maximum of 5 days, and must be used by March 31 of the next year.

Sick leave is separate: 12 days per year, and a doctor's note is only needed for absences longer than 3 consecutive days.

## Remote work

You can work remotely up to 3 days a week. Fully remote arrangements need approval from your department head and HR (contact: Aisha Mensah).

## Equipment

New hires choose between a MacBook Pro 14" or a ThinkPad X1 Carbon. The home-office stipend is €600 one-off, plus €40 per month for internet.
`,
};

export const SAMPLE_QUESTION = 'How many days of leave do I get, and can I carry any over?';
