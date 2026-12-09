import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ServerDownOverlay } from '@/components/feedback/ServerDownOverlay';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Reintentar solo fallos de red o del servidor, nunca 4xx
      retry: (failureCount, error) => (error?.status ?? 500) >= 500 && failureCount < 2,
    },
  },
});

const refreshAll = () => queryClient.invalidateQueries();

export function Providers({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ServerDownOverlay onBack={refreshAll} />
    </QueryClientProvider>
  );
}
