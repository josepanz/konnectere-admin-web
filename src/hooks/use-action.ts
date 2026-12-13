import { toast } from '@konnectere/ui';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { errorMessage } from '../lib/error-message';
import { useAdminT } from '../i18n/use-admin-t';

export interface UseActionOptions<TData, TVars> {
  /** Mensaje de éxito (recibe el resultado). */
  success?: string | ((data: TData, vars: TVars) => string);
  /** Claves a invalidar al terminar bien. */
  invalidate?: readonly QueryKey[];
  onSuccess?: (data: TData, vars: TVars) => void;
}

/** `useMutation` con toasts de éxito/error (problem+json) e invalidación de consultas. */
export function useAction<TData, TVars = void>(
  fn: (vars: TVars) => Promise<TData>,
  options: UseActionOptions<TData, TVars> = {},
) {
  const t = useAdminT();
  const queryClient = useQueryClient();
  return useMutation<TData, unknown, TVars>({
    mutationFn: fn,
    onSuccess: async (data, vars) => {
      if (options.success) {
        toast.success(
          typeof options.success === 'function' ? options.success(data, vars) : options.success,
        );
      }
      await Promise.all(
        (options.invalidate ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      options.onSuccess?.(data, vars);
    },
    onError: (error) => toast.error(errorMessage(error, t)),
  });
}
