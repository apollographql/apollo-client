import type { OperationVariables } from "@apollo/client";

/** @internal */
export type FragmentVariablesOption<
  TFragmentVariables extends OperationVariables,
> =
  {} extends TFragmentVariables ?
    {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables?: TFragmentVariables;
    }
  : {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables: TFragmentVariables;
    };
