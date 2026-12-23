import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Response } from "express";

/**
 * Every error answer has the same shape: `{ status_code, message, data: null }`,
 * plus the refusal fields below when the thrown error carries them.
 *
 * The stack trace and the raw text of an unexpected (non-HTTP) error name
 * files and queries on the server, so they are sent only when NODE_ENV is
 * "development" or "test". Anywhere else (production, or NODE_ENV not set)
 * an unexpected error answers "internal server error" and is logged here.
 */
export const ERROR_DETAIL_ENVIRONMENTS: ReadonlySet<string> = new Set(["development", "test"]);

export function shouldExposeErrorDetail(env: string | undefined = process.env.NODE_ENV): boolean {
  return ERROR_DETAIL_ENVIRONMENTS.has(String(env ?? "").trim().toLowerCase());
}

/** The machine-readable part of a refusal, e.g. MatchCommandRejectedException. */
export type ErrorRefusalFields = { reason?: string; retryAfterFrames?: number };

export function readRefusalFields(payload: unknown): ErrorRefusalFields {
  if (!payload || typeof payload !== "object") return {};
  const raw = payload as Record<string, unknown>;
  const fields: ErrorRefusalFields = {};
  if (typeof raw.reason === "string" && raw.reason.trim()) fields.reason = raw.reason;
  if (typeof raw.retryAfterFrames === "number" && Number.isFinite(raw.retryAfterFrames)) {
    fields.retryAfterFrames = raw.retryAfterFrames;
  }
  return fields;
}

export type ErrorBody = {
  status_code: number;
  message: string;
  data: null;
  stack?: string;
} & ErrorRefusalFields;

/** Pure: the status and body sent for a thrown value. */
export function buildErrorBody(
  exception: unknown,
  exposeDetail: boolean = shouldExposeErrorDetail(),
): { status: number; body: ErrorBody } {
  let status = HttpStatus.INTERNAL_SERVER_ERROR;
  let message = "internal server error";
  let stack: string | undefined;
  let refusal: ErrorRefusalFields = {};

  if (exception instanceof HttpException) {
    status = exception.getStatus();
    const payload = exception.getResponse() as
      | { message?: string | string[]; error?: string }
      | string;
    if (typeof payload === "string") {
      message = payload;
    } else if (Array.isArray(payload?.message)) {
      message = payload.message.join(", ");
    } else if (typeof payload?.message === "string") {
      message = payload.message;
    } else if (typeof payload?.error === "string") {
      message = payload.error;
    } else if (exception.message) {
      message = exception.message;
    }
    refusal = readRefusalFields(payload);
    stack = exception.stack;
  } else if (exception instanceof Error) {
    if (exposeDetail && exception.message) message = exception.message;
    stack = exception.stack;
  }

  const body: ErrorBody = { status_code: status, message, data: null, ...refusal };
  if (exposeDetail && stack) body.stack = stack;
  return { status, body };
}

@Catch()
export class GoExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("GoExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = buildErrorBody(exception);
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        exception instanceof Error ? exception.message : String(exception),
        exception instanceof Error ? exception.stack : undefined,
      );
    }
    response.status(status).json(body);
  }
}
