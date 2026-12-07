import type { OperationVariables } from "@apollo/client";
import type { Reference } from "@apollo/client/cache";

import type { FragmentVariablesOption } from "./FragmentVariablesOption.js";
import type { VariablesOption } from "./VariablesOption.js";

/**
 * The `variables` and `fragmentVariables` options of a fragment API, based on
 * the type of its `from` option.
 *
 * When `from` can be an object other than a `Reference` (such as a query
 * result or a `FragmentType`), the object can contain fragment info that
 * determines the variables implicitly, so both options are optional.
 * Otherwise, `from` only identifies the entity and required variables must
 * be passed.
 *
 * @internal
 */
export type FragmentVariablesOptions<
  TFrom,
  TVariables extends OperationVariables,
  TFragmentVariables extends OperationVariables,
> = [
  Exclude<
    TFrom extends ReadonlyArray<infer TItem> ? TItem : TFrom,
    string | Reference | null | undefined
  >,
] extends [never] ?
  VariablesOption<NoInfer<TVariables>> &
    FragmentVariablesOption<NoInfer<TFragmentVariables>>
: {
    /** {@inheritDoc @apollo/client!QueryOptionsDocumentation#variables:member} */
    variables?: NoInfer<TVariables>;
    /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
    fragmentVariables?: NoInfer<TFragmentVariables>;
  };
