import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client';

interface MappedError {
  status: number;
  message: string;
  error: string;
}

// Known Prisma error codes that have a clear meaning to the client.
const KNOWN_ERRORS: Record<string, MappedError> = {
  P2002: { status: 409, message: 'A record with the same unique value already exists', error: 'Conflict' },
  P2003: { status: 400, message: 'A referenced record does not exist', error: 'Bad Request' },
  P2025: { status: 404, message: 'Record not found', error: 'Not Found' },
  // Serializable transactions can conflict with a concurrent write. The client should retry.
  P2034: {
    status: 409,
    message: 'The record changed while your request was processed. Please try again.',
    error: 'Conflict',
  },
};

/**
 * Turns database errors that reach the HTTP layer into clear client errors.
 * Unknown codes become a generic 500. The details go to the server log only.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const mapped = KNOWN_ERRORS[exception.code];

    if (!mapped) {
      this.logger.error(`Unhandled database error ${exception.code}`, exception.stack);
      response.status(500).json({ statusCode: 500, message: 'Internal server error', error: 'Internal Server Error' });
      return;
    }

    response.status(mapped.status).json({ statusCode: mapped.status, message: mapped.message, error: mapped.error });
  }
}
