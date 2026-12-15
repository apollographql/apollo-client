import type { OperationVariables, TypedDocumentNode } from "@apollo/client";

/**
 * A `DocumentNode` or `TypedDocumentNode` that is not a
 * `TypedFragmentDocumentNode`. Overloads that don't type fragment variables
 * use this type so that only overloads that infer `TFragmentVariables` accept
 * a `TypedFragmentDocumentNode`.
 *
 * @internal
 */
export type NonFragmentDocumentNode<
  TData,
  TVariables extends OperationVariables,
> = TypedDocumentNode<TData, TVariables> & {
  __fragmentVariables?: undefined;
};
