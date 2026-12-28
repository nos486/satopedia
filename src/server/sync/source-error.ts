export type SourceProblem = "http" | "network" | "format" | "tooFew";

/** Why a source could not be used. The data already saved stays as it was. */
export class SourceError extends Error {
  constructor(
    readonly problem: SourceProblem,
    readonly detail = "",
  ) {
    super(`${problem}: ${detail}`);
  }
}
