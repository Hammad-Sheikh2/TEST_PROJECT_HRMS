import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';

interface MappedError {
  status: number;
  message: string;
  error: string;
}

// PostgreSQL error codes that have a clear meaning to the client.
// Full list: https://www.postgresql.org/docs/current/errcodes-appendix.html
const KNOWN_ERRORS: Record<string, MappedError> = {
  // unique_violation
  '23505': { status: 409, message: 'A record with the same unique value already exists', error: 'Conflict' },
  // foreign_key_violation
  '23503': { status: 400, message: 'A referenced record does not exist', error: 'Bad Request' },
  // serialization_failure: a serializable transaction conflicted with a concurrent write. The client should retry.
  '40001': {
    status: 409,
    message: 'The record changed while your request was processed. Please try again.',
    error: 'Conflict',
  },
};

/**
 * Turns database errors that reach the HTTP layer into clear client errors.
 * Unknown codes become a generic 500. The details go to the server log only.
 */
@Catch(QueryFailedError, EntityNotFoundError)
export class DatabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseExceptionFilter.name);

  catch(exception: QueryFailedError | EntityNotFoundError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    // A *OrFail lookup found no row
    if (exception instanceof EntityNotFoundError) {
      response.status(404).json({ statusCode: 404, message: 'Record not found', error: 'Not Found' });
      return;
    }

    const code = (exception.driverError as { code?: string } | undefined)?.code ?? 'unknown';
    const mapped = KNOWN_ERRORS[code];
    if (!mapped) {
      this.logger.error(`Unhandled database error ${code}`, exception.stack);
      response.status(500).json({ statusCode: 500, message: 'Internal server error', error: 'Internal Server Error' });
      return;
    }

    response.status(mapped.status).json({ statusCode: mapped.status, message: mapped.message, error: mapped.error });
  }
}
