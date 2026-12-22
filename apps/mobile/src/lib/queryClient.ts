import { QueryClient } from '@tanstack/react-query';
import { subscribeLanguage } from '../i18n';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// logic.md 29.2 LG3: texts the server writes are fetched again in the new language.
subscribeLanguage(() => {
  void queryClient.invalidateQueries();
});
