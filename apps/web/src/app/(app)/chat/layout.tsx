import { ConversationList } from '@/components/chat/conversation-list';

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full">
      <ConversationList />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
