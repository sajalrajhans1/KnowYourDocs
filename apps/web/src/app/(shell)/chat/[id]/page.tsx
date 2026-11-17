import { ChatScreen } from '@/components/chat/chat-screen';

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // key: a different conversation gets a fresh component (and a fresh stream state).
  return <ChatScreen key={id} conversationId={id} />;
}
