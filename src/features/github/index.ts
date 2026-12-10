// Server-safe entry point of the GitHub feature. The client, the refresh service and every module that touches
// the token are `server-only` (GHB-022); client code imports `client.tsx` only.
export {
  CALENDAR_WEEKS,
  CalendarShapeError,
  levelFor,
  monthLabels,
  normaliseCalendar,
  weekdayOf,
} from "./lib/calendar";
export { contributionsLine, formatStatValue, formatTotal } from "./lib/format";
export {
  githubCalendarSchema,
  type GithubCalendar,
  type GithubDay,
  type GithubWeek,
  type HeatLevel,
} from "./schemas/github";
export {
  CONTRIBUTIONS_QUERY,
  GITHUB_GRAPHQL_URL,
  GITHUB_MAX_BODY_BYTES,
  GITHUB_MAX_RESET_MS,
  GITHUB_TIMEOUT_MS,
  fetchContributionCalendar,
  type GithubDeps,
  type GithubFetchResult,
} from "./server/client";
export {
  GITHUB_FAILURE_CODES,
  GITHUB_WARNINGS,
  isGithubFailureCode,
  type GithubFailureCode,
  type GithubWarning,
} from "./lib/failure-codes";
export type { GithubFailure } from "./server/errors";
export {
  deleteGithubSnapshot,
  githubSaveNeedsRefresh,
  githubSnapshotReplaced,
  readGithubSnapshot,
  sameGithubUser,
  storedCalendar,
  type GithubExecutor,
  type GithubSnapshotDeps,
} from "./server/snapshot";
export {
  CRON_MIN_AGE,
  GITHUB_TOKEN_KEY,
  RETRY_MIN_AGE,
  refreshGithubSnapshot,
  type RefreshDeps,
  type RefreshResult,
  type RefreshTrigger,
} from "./server/refresh";
export { getGithubHome, readGithubHome, type GithubHomeView } from "./server/home";
