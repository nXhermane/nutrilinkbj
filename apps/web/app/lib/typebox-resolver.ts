import {
  set,
  type FieldErrors,
  type FieldValues,
  type Resolver,
} from 'react-hook-form';
import type { TSchema } from 'typebox';
import { Value } from 'typebox/value';

type TypeboxError = {
  keyword: string;
  instancePath: string;
  schemaPath: string;
  message: string;
  params: Record<string, unknown>;
};

type Options = {
  rootField?: string;
  formatMessage?: (error: TypeboxError) => string;
};

const toFieldPath = (instancePath: string) =>
  instancePath.replace(/^\//, '').replace(/\//g, '.');

export function createTypeboxResolver<T extends FieldValues>(
  schema: TSchema,
  { rootField, formatMessage }: Options = {},
): Resolver<T> {
  return async (values) => {
    const issues = [...Value.Errors(schema, values)] as TypeboxError[];

    if (issues.length === 0) {
      return { values: values as T, errors: {} };
    }

    const errors: Record<string, unknown> = {};

    for (const issue of issues) {
      const path = toFieldPath(issue.instancePath) || rootField;
      if (!path) continue;

      const alreadySet = path
        .split('.')
        .reduce<Record<string, unknown>>(
          (acc, key) => acc?.[key] as Record<string, unknown>,
          errors,
        );
      if (alreadySet) continue;

      set(errors, path, {
        type: issue.keyword,
        message: formatMessage ? formatMessage(issue) : issue.message,
      });
    }

    return { values: {}, errors: errors as FieldErrors<T> };
  };
}
