const plain = (value: unknown): string => JSON.stringify(value ?? null, (_, one: unknown) => (one && typeof one === 'object' && !Array.isArray(one) ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => (a < b ? -1 : 1))) : one))

/** Whether two values say the same, in whichever order what is in them comes: Postgres keeps that in an order of its own. */
export const isSame = (one: unknown, other: unknown): boolean => plain(one) === plain(other)
