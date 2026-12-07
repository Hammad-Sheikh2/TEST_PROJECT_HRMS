import type { EntityManager, EntityTarget, ObjectLiteral } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

/** Keeps only the fields whose value is not undefined. null stays, because it clears a column. */
export function definedFields<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>;
}

/**
 * Updates the fields that were sent, and does nothing when none were.
 * TypeORM rejects an UPDATE with no columns, but a PATCH with no changes should succeed.
 */
export async function patchRow<T extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  id: string,
  values: Partial<T>,
): Promise<void> {
  const fields = definedFields(values);
  if (Object.keys(fields).length > 0) {
    await manager.update(entity, id, fields as QueryDeepPartialEntity<T>);
  }
}

/** A LIKE pattern that matches the text anywhere. % and _ in the search text match themselves, not wildcards. */
export function likeContains(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
