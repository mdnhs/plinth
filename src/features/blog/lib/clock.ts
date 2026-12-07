/**
 * The blog's clock (BLG-006, BLG-008, OD-189). Every time rule takes `now` as an argument; the service's default is
 * `systemClock`, and tests pass a fixed instant (or set the system time for the cached reads). No cron and no
 * environment variable: a scheduled post becomes public by the visibility rule once its time has come.
 */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
