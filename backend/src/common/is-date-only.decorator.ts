import { registerDecorator, ValidationOptions } from 'class-validator';
import { isValidDateOnly } from './dates';

/** Validates a 'YYYY-MM-DD' calendar date. Used on DTO fields that store a date with no time. */
export function IsDateOnly(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isDateOnly',
      target: target.constructor,
      propertyName: String(propertyName),
      options: { message: `${String(propertyName)} must be a real date in YYYY-MM-DD format`, ...options },
      validator: {
        validate: (value: unknown) => typeof value === 'string' && isValidDateOnly(value),
      },
    });
  };
}
