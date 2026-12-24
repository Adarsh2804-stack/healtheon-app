import { useEffect, useState } from 'react'

/**
 * Returns a debounced version of `value` that only updates after `ms`
 * milliseconds of inactivity. Defaults to 300ms.
 */
export function useDebouncedValue<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState<T>(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])

  return debounced
}
