/** An error whose message is safe to show to the user, with an HTTP status. */
export class HttpError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}
