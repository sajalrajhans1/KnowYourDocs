'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { ApiError } from '@/lib/api';
import { AuthProvider } from '@/lib/auth';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // Don't retry errors that won't fix themselves (4xx).
            retry: (count, error) =>
              !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
              count < 2,
          },
        },
      }),
  );
  // The entrance animation (.enter-*) is for a fresh load only: once the page
  // has settled, mark <html> so client-side navigation doesn't replay it.
  useEffect(() => {
    const t = setTimeout(() => (document.documentElement.dataset.entered = '1'), 1600);
    return () => clearTimeout(t);
  }, []);

  return (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
      <Toaster position="bottom-right" theme="dark" />
    </QueryClientProvider>
  );
}
