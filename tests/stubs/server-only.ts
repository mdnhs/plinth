// `server-only` throws unless resolved under the `react-server` condition, which only Next applies. Vitest runs
// server modules directly, so it resolves the marker to this empty module (vitest.config.mts).
export {};
