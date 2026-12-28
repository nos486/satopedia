/** The moment that the sky shows. It can run ahead of the real time, or faster than it. */
export type Clock = { shown: number; since: number; speed: number };

export const liveClock = (): Clock => ({ shown: Date.now(), since: Date.now(), speed: 1 });
export const timeOf = ({ shown, since, speed }: Clock, now = Date.now()) => shown + (now - since) * speed;
/** The same moment, from which the time goes on at another speed. */
export const atSpeed = (clock: Clock, speed: number, now = Date.now()): Clock => ({ shown: timeOf(clock, now), since: now, speed });
export const startAt = (moment: number, speed = 1, now = Date.now()): Clock => ({ shown: moment, since: now, speed });
/** Whether the clock shows the present, to within what nobody would notice in the sky. */
export const isLive = (clock: Clock, now = Date.now()) => clock.speed === 1 && Math.abs(timeOf(clock, now) - now) < 2000;
