import type { QueryClient } from "@tanstack/react-query";

/**
 * Every query key the client uses. A key that is an array constant is also
 * the invalidation prefix for the keys built from it below.
 */
export const queryKeys = {
  /** The active vehicles; also the prefix of every vehicle query. */
  vehicles: ["vehicles"],
  /** Active and deactivated vehicles. */
  allVehicles: ["vehicles", "all"],

  fillUps: ["fill-ups"],
  fillUpPage: (
    page: number,
    vehicleId: string,
    dateFrom: string,
    dateTo: string
  ) => ["fill-ups", page, vehicleId, dateFrom, dateTo],
  recentFillUps: (vehicleId: string) => ["fill-ups", "recent", vehicleId],
  chartFillUps: (vehicleId: string) => ["fill-ups", "chart", vehicleId],
  fillUp: (id: string) => ["fill-up", id],

  stats: ["stats"],
  statsFor: (vehicleId: string) => ["stats", vehicleId],

  ynabImports: ["ynab-imports"],
  ynabImportPage: (page: number, status: string) => [
    "ynab-imports",
    page,
    status,
  ],
  ynabConfig: ["ynab-config"],
  ynabPlans: ["ynab-plans"],
  ynabAccounts: ["ynab-accounts"],
  ynabAccountsFor: (planId: string | null | undefined) => ["ynab-accounts", planId],
  ynabCategories: ["ynab-categories"],
  ynabCategoriesFor: (planId: string | null | undefined) => ["ynab-categories", planId],
  ynabAccountsCached: ["ynab-accounts-cached"],
  ynabCategoriesCached: ["ynab-categories-cached"],

  stationSuggestions: (query: string) => ["station-suggestions", query],
  nearbyStations: (
    latitude: number | null | undefined,
    longitude: number | null | undefined
  ) => [
    "nearby-stations",
    latitude,
    longitude,
  ],

  healthVersion: ["health-version"],
} as const;

/**
 * Mark everything derived from fill-ups stale: the lists, the statistics and,
 * when `id` is given, that fill-up's own record.
 */
export function invalidateFillUpData(
  queryClient: QueryClient,
  id?: string
): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.fillUps }),
    queryClient.invalidateQueries({ queryKey: queryKeys.stats }),
    ...(id
      ? [queryClient.invalidateQueries({ queryKey: queryKeys.fillUp(id) })]
      : []),
  ]);
}
