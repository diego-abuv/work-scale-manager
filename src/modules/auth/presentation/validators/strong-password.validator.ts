import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { passwordPolicyViolations } from '../../domain/password-policy.js';

@ValidatorConstraint({ name: 'isStrongPassword', async: false })
export class IsStrongPasswordConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return (
      typeof value === 'string' && passwordPolicyViolations(value).length === 0
    );
  }

  defaultMessage(args: ValidationArguments): string {
    const violations =
      typeof args.value === 'string'
        ? passwordPolicyViolations(args.value)
        : [];

    return violations.length > 0
      ? violations.join('; ')
      : `${args.property} must be a strong password`;
  }
}

export function IsStrongPassword(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isStrongPassword',
      target: target.constructor,
      propertyName: propertyName.toString(),
      options: validationOptions,
      constraints: [],
      validator: IsStrongPasswordConstraint,
    });
  };
}
