const rad = Math.PI / 180;

/** Share of a linear wave's power that a linear probe takes in when it is turned `error` degrees away. */
export const wantedShare = (error: number) => Math.cos(error * rad) ** 2;
/** Share of the opposite polarization that leaks in at the same time. */
export const oppositeShare = (error: number) => Math.sin(error * rad) ** 2;
