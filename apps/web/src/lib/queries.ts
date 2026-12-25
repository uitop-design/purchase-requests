import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export const useApprovals = () => useQuery({ queryKey: ['approvals'], queryFn: api.approvals });
export const useSuppliers = () => useQuery({ queryKey: ['suppliers'], queryFn: api.suppliers });
export const useLimits = (quarter: string) =>
  useQuery({ queryKey: ['limits', quarter], queryFn: () => api.limits(quarter) });

/**
 * A single decision can move limits, inboxes, orders and the overview, so every write refreshes
 * everything except the list of people.
 */
export function useWrite<Input, Output>(
  mutationFn: (input: Input) => Promise<Output>,
  onDone?: (output: Output) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (output) => {
      onDone?.(output);
      await client.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== 'directory',
      });
    },
  });
}
