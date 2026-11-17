import { redirect } from 'next/navigation';

/** Old URL for a new chat: the home page is the new chat now. */
export default async function LegacyNewChat({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const doc = (await searchParams).doc;
  redirect(typeof doc === 'string' ? `/?doc=${encodeURIComponent(doc)}` : '/');
}
