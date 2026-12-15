/**
 * Intersect with a `DocumentNode` or `TypedDocumentNode` to prevent a
 * `TypedFragmentDocumentNode` from being assignable. Overloads that don't type
 * fragment variables use this type so that only overloads that infer
 * `TFragmentVariables` accept a `TypedFragmentDocumentNode`.
 *
 * @internal
 */
export type WithoutFragmentVariables = {
  __fragmentVariables?: undefined;
};
