import type { OperationVariables } from "@apollo/client";

/** @internal */
export type FragmentVariablesOption<TVariables extends OperationVariables> =
  {} extends TVariables ?
    {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables?: TVariables;
    }
  : {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables: TVariables;
    };
