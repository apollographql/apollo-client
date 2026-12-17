/** @internal */
export type FragmentVariablesOption<TFragmentVariables> =
  // `TFragmentVariables` is `unknown` when it can't be inferred because the
  // document is not a `TypedFragmentDocumentNode`. Fragment variables are only
  // allowed with a `TypedFragmentDocumentNode`.
  unknown extends TFragmentVariables ?
    {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables?: never;
    }
  : {} extends TFragmentVariables ?
    {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables?: TFragmentVariables;
    }
  : {
      /** {@inheritDoc @apollo/client!FragmentOptionsDocumentation#fragmentVariables:member} */
      fragmentVariables: TFragmentVariables;
    };
