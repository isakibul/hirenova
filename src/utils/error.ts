type HttpError = Error & { status?: number };

const createHttpError = (msg: string, status: number): HttpError => {
  const error: HttpError = new Error(msg);
  error.status = status;
  return error;
};

const serverError = (msg = "Internal Server Error") => createHttpError(msg, 500);
const badRequest = (msg = "Bad Request") => createHttpError(msg, 400);
const notFound = (msg = "Not Found") => createHttpError(msg, 404);
const authenticationError = (msg = "Authentication failed") => createHttpError(msg, 401);
const authorizationError = (msg = "Permission denied") => createHttpError(msg, 403);
const serviceUnavailable = (msg = "Service unavailable") => createHttpError(msg, 503);

module.exports = {
  serverError,
  badRequest,
  notFound,
  authenticationError,
  authorizationError,
  serviceUnavailable,
};
