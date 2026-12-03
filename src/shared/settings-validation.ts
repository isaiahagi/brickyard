/** Ignore unknown keys and invalid persisted values instead of trusting localStorage. */
export function validatedSettings<T extends object>(
  defaults: T,
  raw: unknown,
  choices: Partial<Record<keyof T, readonly string[]>>
): T {
  const result = { ...defaults }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    const value = (raw as Partial<T>)[key]
    if (typeof defaults[key] === 'boolean' && typeof value === 'boolean') result[key] = value as T[keyof T]
    else if (typeof value === 'string' && choices[key]?.includes(value)) result[key] = value as T[keyof T]
  }
  return result
}
