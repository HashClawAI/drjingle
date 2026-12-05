/** Base URL for the Patoshi mempool worker API (no trailing slash). */
export const patoshiMonitorBaseUrl = (
  import.meta.env.PUBLIC_PATOSHI_MONITOR_URL || 'https://monitor.drjingle.com'
).replace(/\/$/, '');