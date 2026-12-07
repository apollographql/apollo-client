// TEMPORARY: remove this file before merging the PR.
//
// This declares the types added in
// https://github.com/dotansimha/graphql-typed-document-node/pull/186 so that
// this work is not blocked until a new version of
// `@graphql-typed-document-node/core` is released. When that version is
// released, update the dependency and delete this file. Also remove it from
// the `types` array in `tsconfig.build.json`.
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";

declare module "@graphql-typed-document-node/core" {
  export interface FragmentVariablesDecoration<TFragmentVariables> {
    /**
     * This type is used to ensure that the fragment variables you pass in to the fragment are assignable to
     * FragmentVariables. The method is never actually implemented, but the type is valid because we list it
     * as optional
     */
    __fragmentVariables?: (fragmentVariables: TFragmentVariables) => void;
  }

  /**
   * A TypedDocumentNode for fragment documents that also tracks fragment variables.
   *
   * Fragment variables are defined on the fragment and provided as arguments to fragment spreads.
   * Operation variables are provided to the operation that includes the fragment. Tracking them
   * separately allows each to be typed independently.
   * @example
   * const myFragment = { ... }; // TypedFragmentDocumentNode<R, F, V>
   * type ResultType = ResultOf<typeof myFragment>; // Now it's R
   * type FragmentVariablesType = FragmentVariablesOf<typeof myFragment>; // Now it's F
   * type VariablesType = VariablesOf<typeof myFragment>; // Now it's V
   */
  export type TypedFragmentDocumentNode<
    TResult = { [key: string]: any },
    TFragmentVariables = { [key: string]: any },
    TOperationVariables = { [key: string]: never },
  > = TypedDocumentNode<TResult, TOperationVariables> &
    FragmentVariablesDecoration<TFragmentVariables>;

  /**
   * Helper for extracting a TypeScript type for fragment variables from a TypedFragmentDocumentNode.
   * Use VariablesOf to get the operation variables.
   * @example
   * const myFragment = { ... }; // TypedFragmentDocumentNode<R, F, V>
   * type FragmentVariablesType = FragmentVariablesOf<typeof myFragment>; // Now it's F
   */
  export type FragmentVariablesOf<T> =
    T extends FragmentVariablesDecoration<infer VariablesType> ? VariablesType
    : never;
}
