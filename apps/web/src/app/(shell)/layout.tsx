import { AppShell } from '@/components/shell/app-shell';

/** Every page shares the sidebar shell. Pages are public: guests can browse and chat. */
export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
