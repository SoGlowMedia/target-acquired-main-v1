// /lib/guardedQuery.ts
import { useAuth } from '@/contexts/AuthProvider';
import { useQuery, UseQueryOptions } from '@tanstack/react-query';

export function useGuardedQuery<T>(
  fn: () => Promise<T>, 
  optionsOrDeps?: Partial<UseQueryOptions<T>> & { deps?: any[] } | any[]
) {
  const { session } = useAuth();
  
  // Handle backward compatibility - check if second param is array (old format)
  let options: Partial<UseQueryOptions<T>> & { deps?: any[] };
  if (Array.isArray(optionsOrDeps)) {
    // Old format: second parameter is deps array
    options = { deps: optionsOrDeps };
  } else {
    // New format: second parameter is options object
    options = optionsOrDeps || {};
  }
  
  const { deps = [], ...queryOptions } = options;
  const enabled = session !== undefined && !!session && (queryOptions.enabled !== false);
  
  const q = useQuery({ 
    queryKey: ['gq', ...deps], 
    queryFn: fn, 
    enabled,
    ...queryOptions
  });
  
  return { 
    ...q, 
    session, 
    loading: q.isLoading, 
    error: q.error as any,
    refetch: q.refetch
  };
}