/** A failure with a status and a code the page and API callers can act on. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) =>
  new AppError(404, "not_found", `No ${what} with that id.`);
