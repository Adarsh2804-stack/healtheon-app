/* Every date and time on the platform is shown in UTC (there is no time zone setting).
   Date formatting calls that don't name a time zone get UTC. */
type Fmt = (this: Date, locales?: string | string[], options?: Intl.DateTimeFormatOptions) => string
for (const k of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
  const orig = Date.prototype[k] as Fmt
  ;(Date.prototype as unknown as Record<string, Fmt>)[k] = function (this: Date, locales, options) {
    return orig.call(this, locales, { timeZone: 'UTC', ...(options ?? {}) })
  }
}
export {}
