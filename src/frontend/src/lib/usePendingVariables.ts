import { useMutationState, type MutationKey } from "@tanstack/react-query";

/**
 * The variables of every call still running for the mutations with this key.
 * A single useMutation only reports its latest call, so a list whose rows can
 * each start one needs this to mark every busy row.
 */
export function usePendingVariables<TVariables>(
  mutationKey: MutationKey
): TVariables[] {
  return useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (mutation) => mutation.state.variables as TVariables,
  });
}
