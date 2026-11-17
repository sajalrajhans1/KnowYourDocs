import { InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { type PostgrestError } from '@supabase/supabase-js';

const logger = new Logger('Database');

/** Unwraps a supabase-js result, turning PostgREST errors into HTTP exceptions. */
export function unwrap<T>(
  result: { data: T; error: PostgrestError | null },
  notFoundMessage = 'Not found',
): NonNullable<T> {
  if (result.error) {
    // PGRST116: `.single()` matched zero rows (RLS hides other users' rows too).
    // 22P02: malformed uuid in a filter.
    if (result.error.code === 'PGRST116' || result.error.code === '22P02') {
      throw new NotFoundException(notFoundMessage);
    }
    logger.error(`${result.error.code}: ${result.error.message}`, result.error.details);
    throw new InternalServerErrorException('Database error');
  }
  if (result.data === null || result.data === undefined)
    throw new NotFoundException(notFoundMessage);
  return result.data;
}
