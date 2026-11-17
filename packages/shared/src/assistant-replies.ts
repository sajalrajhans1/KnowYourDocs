/**
 * Fixed replies for turns that don't need a model: the visitor has no
 * knowledge base yet, so there is nothing to answer from. Shared so the API
 * (signed-in users) and the web app (visitors without a session) say the same.
 */

type SmallTalk = 'greeting' | 'thanks' | 'goodbye';

const GREETING =
  /^(hi+|hey+|hello+|hiya|howdy|yo|sup|hola|namaste|good (morning|afternoon|evening|day)|greetings|how are (you|u)( doing)?|how('?s| is) it going|what'?s up|wh?at'?s up)\b/;
const THANKS = /^(thanks|thank (you|u)|thx|ty|cheers|much appreciated|appreciate it)\b/;
const GOODBYE = /^(bye|goodbye|see (you|ya)|later|good ?night|take care)\b/;

/** "hi", "hello there!", "thanks a lot" and the like: short social messages, not questions. */
export function classifySmallTalk(message: string): SmallTalk | null {
  const text = message
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.split(' ').length > 6) return null;
  if (GREETING.test(text)) return 'greeting';
  if (THANKS.test(text)) return 'thanks';
  if (GOODBYE.test(text)) return 'goodbye';
  return null;
}

const STEPS = `**To add your first document:**

1. **Upload a file:** click the **+** in the message box and choose a PDF, TXT or Markdown file (up to 10 MB).
2. **Or write one:** open [Your documents](/documents/new) and paste or type your text.
3. Give it a few seconds to index, then ask me anything about it.`;

/** Reply when the visitor has no documents at all. */
export function noDocumentsReply(message: string): string {
  switch (classifySmallTalk(message)) {
    case 'greeting':
      return `Hey! I’m doing well, thanks for asking. 👋

I’m KnowYourDocs: I answer questions using **your own documents**, with sources. You haven’t added any yet, so let’s start there.

${STEPS}`;
    case 'thanks':
      return `You’re welcome! Whenever you’re ready, add a document and I’ll answer questions about it.

${STEPS}`;
    case 'goodbye':
      return `Bye for now! Next time, add a document and I’ll answer your questions about it.`;
    default:
      return `I can’t answer that yet: **your knowledge base is empty.**

I only answer questions using the documents you add, so I don’t make things up or act as a general chatbot. Add a document and ask again.

${STEPS}`;
  }
}

/** Reply when documents exist but none has finished indexing. */
export function stillIndexingReply(message: string): string {
  const greeting = classifySmallTalk(message) === 'greeting' ? 'Hey! ' : '';
  return `${greeting}Your documents are still being indexed, so I can’t search them yet. This usually takes a few seconds. Try again in a moment, or check their status in [Your documents](/documents).`;
}
