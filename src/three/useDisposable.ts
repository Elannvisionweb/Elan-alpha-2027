import { useEffect, useMemo } from 'react'

function disposeDeep(value: unknown, seen = new Set<unknown>()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return
  seen.add(value)
  const d = (value as { dispose?: unknown }).dispose
  if (typeof d === 'function') {
    d.call(value)
    return
  }
  const items = Array.isArray(value) ? value : Object.values(value)
  for (const item of items) disposeDeep(item, seen)
}

/**
 * useMemo for GPU resources: creates once and, on unmount, disposes every
 * geometry / material / texture found in the returned object or array.
 */
export function useDisposable<T extends object>(factory: () => T): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, [])
  useEffect(() => () => disposeDeep(value), [value])
  return value
}
