import * as React from "react";

import type {
  ApolloClient,
  DataValue,
  DocumentNode,
  GetDataState,
  OperationVariables,
  TypedDocumentNode,
  TypedFragmentDocumentNode,
} from "@apollo/client";
import type { ApolloCache, MissingTree } from "@apollo/client/cache";
import type { MaybeMasked } from "@apollo/client/masking";
import type {
  DocumentationTypes as UtilityDocumentationTypes,
  FragmentVariablesOption,
  ObjectWithFragmentInfo,
  VariablesOption,
  WithoutFragmentVariables,
} from "@apollo/client/utilities/internal";
import { fragmentInfoSymbol } from "@apollo/client/utilities/internal";

import { useDeepMemo, wrapHook } from "./internal/index.js";
import { useApolloClient } from "./useApolloClient.js";
import { useSyncExternalStore } from "./useSyncExternalStore.js";

export declare namespace useFragment {
  export namespace Base {
    export interface Options<TData, TVariables extends OperationVariables> {
      /**
       * A GraphQL document created using the `gql` template string tag from
       * `graphql-tag` with one or more fragments which will be used to determine
       * the shape of data to read. If you provide more than one fragment in this
       * document then you must also specify `fragmentName` to select a single.
       */
      fragment: DocumentNode | TypedDocumentNode<TData, TVariables>;

      /**
       * The name of the fragment in your GraphQL document to be used. If you do
       * not provide a `fragmentName` and there is only one fragment in your
       * `fragment` document then that fragment will be used.
       */
      fragmentName?: string;

      /**
       * An object or array containing a `__typename` and primary key fields
       * (such as `id`) identifying the entity object from which the fragment will
       * be retrieved, or a `{ __ref: "..." }` reference, or a `string` ID (uncommon).
       */
      from:
        | useFragment.FromOptionValue<TData>
        | Array<useFragment.FromOptionValue<TData> | null>
        | null;

      /**
       * Whether to read from optimistic or non-optimistic cache data. If
       * this named option is provided, the optimistic parameter of the
       * readQuery method can be omitted.
       *
       * @defaultValue true
       */
      optimistic?: boolean;

      /**
       * The instance of `ApolloClient` to use to look up the fragment.
       *
       * By default, the instance that's passed down via context is used, but you
       * can provide a different instance here.
       *
       * @docGroup 1. Operation options
       */
      client?: ApolloClient;
    }
  }

  export type Options<
    TData,
    TVariables extends OperationVariables,
  > = Base.Options<TData, TVariables> & VariablesOption<NoInfer<TVariables>>;

  namespace DocumentationTypes {
    namespace useFragment {
      export interface Options<
        TData = unknown,
        TVariables extends OperationVariables = OperationVariables,
        TFragmentVariables extends OperationVariables = OperationVariables,
      > extends Base.Options<TData, TVariables>,
          UtilityDocumentationTypes.VariableOptions<TVariables>,
          UtilityDocumentationTypes.FragmentVariableOptions<TFragmentVariables> {}
    }
  }

  /**
   * Acceptable values provided to the `from` option.
   */
  export type FromOptionValue<TData> = ApolloCache.FromOptionValue<TData>;

  // TODO: Update this to return `null` when there is no data returned from the
  // fragment.
  export type Result<TData> =
    | ({
        /** {@inheritDoc @apollo/client/react!useFragment.DocumentationTypes.useFragment.Result#complete:member} */
        complete: true;
        /** {@inheritDoc @apollo/client/react!useFragment.DocumentationTypes.useFragment.Result#missing:member} */
        missing?: never;
      } & GetDataState<MaybeMasked<TData>, "complete">)
    | {
        /** {@inheritDoc @apollo/client/react!useFragment.DocumentationTypes.useFragment.Result#complete:member} */
        complete: false;
        /** {@inheritDoc @apollo/client/react!useFragment.DocumentationTypes.useFragment.Result#missing:member} */
        missing?: MissingTree;
        /** {@inheritDoc @apollo/client!QueryResultDocumentation#data:member} */
        data: TData extends Array<infer TItem> ?
          Array<DataValue.Partial<TItem> | null>
        : DataValue.Partial<TData>;
        /** {@inheritDoc @apollo/client!QueryResultDocumentation#dataState:member} */
        dataState: "partial";
      };

  export namespace DocumentationTypes {
    namespace useFragment {
      export interface Result<TData> {
        data: MaybeMasked<TData> | DataValue.Partial<MaybeMasked<TData>>;
        complete: boolean;
        /**
         * A tree of all `MissingFieldError` messages reported during fragment reading, where the branches of the tree indicate the paths of the errors within the query result.
         */
        missing?: MissingTree;
      }
    }
  }
  export namespace DocumentationTypes {
    /** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
    export function useFragment<
      TData = unknown,
      TVariables extends OperationVariables = OperationVariables,
    >({
      fragment,
      from,
      fragmentName,
      variables,
      optimistic,
      client,
    }: useFragment.Options<TData, TVariables>): useFragment.Result<TData>;
  }
}

/**
 * `useFragment` represents a lightweight live binding into the Apollo Client Cache and enables Apollo Client to broadcast very specific fragment results to individual components. This hook returns an always-up-to-date view of whatever data the cache currently contains for a given fragment. `useFragment` never triggers network requests of its own.
 *
 * Note that the `useQuery` hook remains the primary hook responsible for querying and populating data in the cache ([see the API reference](./hooks#usequery)). As a result, the component reading the fragment data via `useFragment` is still subscribed to all changes in the query data, but receives updates only when that fragment's specific data change.
 *
 * To view a `useFragment` example, see the [Fragments](https://www.apollographql.com/docs/react/data/fragments#usefragment) page.
 */
export function useFragment<
  TData = unknown,
  TVariables extends OperationVariables = OperationVariables,
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedDocumentNode<TData, TVariables> & WithoutFragmentVariables;
    from: Array<useFragment.FromOptionValue<TData>>;
  }
): useFragment.Result<Array<TData>>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  TData = unknown,
  TVariables extends OperationVariables = OperationVariables,
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedDocumentNode<TData, TVariables> & WithoutFragmentVariables;
    from: Array<null>;
  }
): useFragment.Result<Array<null>>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  TData = unknown,
  TVariables extends OperationVariables = OperationVariables,
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedDocumentNode<TData, TVariables> & WithoutFragmentVariables;
    from: Array<useFragment.FromOptionValue<TData> | null>;
  }
): useFragment.Result<Array<TData | null>>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  TData = unknown,
  TVariables extends OperationVariables = OperationVariables,
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedDocumentNode<TData, TVariables> & WithoutFragmentVariables;
  }
): useFragment.Result<TData>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  // eslint-disable-next-line local-rules/tdata-tvariables-order
  TData,
  // `TFragmentVariables` is unconstrained so that it is `unknown`
  // when the document is not a `TypedFragmentDocumentNode`.
  TFragmentVariables,
  TVariables extends OperationVariables,
  // this overload should never be manually defined, it should always be inferred
  _INFERENCE_ONLY_DO_NOT_SPECIFY extends "inferred",
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedFragmentDocumentNode<TData, TFragmentVariables, TVariables>;
    from: Array<useFragment.FromOptionValue<TData>>;
  } & FragmentVariablesOption<NoInfer<TFragmentVariables>>
): useFragment.Result<Array<TData>>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  // eslint-disable-next-line local-rules/tdata-tvariables-order
  TData,
  // `TFragmentVariables` is unconstrained so that it is `unknown`
  // when the document is not a `TypedFragmentDocumentNode`.
  TFragmentVariables,
  TVariables extends OperationVariables,
  // this overload should never be manually defined, it should always be inferred
  _INFERENCE_ONLY_DO_NOT_SPECIFY extends "inferred",
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedFragmentDocumentNode<TData, TFragmentVariables, TVariables>;
    from: Array<null>;
  } & FragmentVariablesOption<NoInfer<TFragmentVariables>>
): useFragment.Result<Array<null>>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  // eslint-disable-next-line local-rules/tdata-tvariables-order
  TData,
  // `TFragmentVariables` is unconstrained so that it is `unknown`
  // when the document is not a `TypedFragmentDocumentNode`.
  TFragmentVariables,
  TVariables extends OperationVariables,
  // this overload should never be manually defined, it should always be inferred
  _INFERENCE_ONLY_DO_NOT_SPECIFY extends "inferred",
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedFragmentDocumentNode<TData, TFragmentVariables, TVariables>;
    from: Array<useFragment.FromOptionValue<TData> | null>;
  } & FragmentVariablesOption<NoInfer<TFragmentVariables>>
): useFragment.Result<Array<TData | null>>;

/** {@inheritDoc @apollo/client/react!useFragment:function(1)} */
export function useFragment<
  // eslint-disable-next-line local-rules/tdata-tvariables-order
  TData,
  // `TFragmentVariables` is unconstrained so that it is `unknown`
  // when the document is not a `TypedFragmentDocumentNode`.
  TFragmentVariables,
  TVariables extends OperationVariables,
  // this overload should never be manually defined, it should always be inferred
  _INFERENCE_ONLY_DO_NOT_SPECIFY extends "inferred",
>(
  options: useFragment.Options<TData, TVariables> & {
    fragment: TypedFragmentDocumentNode<TData, TFragmentVariables, TVariables>;
  } & FragmentVariablesOption<NoInfer<TFragmentVariables>>
): useFragment.Result<TData>;

export function useFragment<
  TData = unknown,
  TVariables extends OperationVariables = OperationVariables,
  TFragmentVariables extends OperationVariables = OperationVariables,
>(
  options: useFragment.Options<TData, TVariables> & {
    fragmentVariables?: TFragmentVariables;
  }
): useFragment.Result<TData> | useFragment.Result<Array<TData | null>> {
  "use no memo";
  return wrapHook(
    "useFragment",
    useFragment_,
    useApolloClient(options.client)
  )(options);
}

function useFragment_<
  TData,
  TVariables extends OperationVariables,
  TFragmentVariables extends OperationVariables,
>(
  options: useFragment.Options<TData, TVariables> & {
    fragmentVariables?: TFragmentVariables;
  }
): useFragment.Result<TData> | useFragment.Result<Array<TData | null>> {
  const client = useApolloClient(options.client);
  const { from, ...rest } = options;
  const { cache } = client;

  // We calculate the cache id separately because we don't want changes to non
  // key fields in the `from` property to recreate the observable. If the cache
  // identifier stays the same between renders, we want to reuse the existing
  // subscription.
  const ids = useDeepMemo(() => {
    const fromArray = Array.isArray(from) ? from : [from];

    const ids = fromArray.map((value) =>
      typeof value === "string" ? value
      : value === null ? null
      : cache.identify(value)
    );

    return Array.isArray(from) ? ids : ids[0];
  }, [cache, from]);

  // `useDeepMemo` does not compare symbol keys, so the fragment info is
  // passed as a separate dependency to recreate the observable when it changes.
  const fragmentInfo =
    Array.isArray(from) ?
      from.map(
        (value) =>
          (value as ObjectWithFragmentInfo | null)?.[fragmentInfoSymbol]
      )
    : (from as ObjectWithFragmentInfo | null)?.[fragmentInfoSymbol];

  const stableOptions = useDeepMemo(
    () => ({ ...rest, from }),
    [rest, ids, fragmentInfo]
  );

  const observable = React.useMemo(
    () =>
      client.watchFragment(
        stableOptions as ApolloClient.WatchFragmentOptions<TData, TVariables>
      ),
    [client, stableOptions]
  ) as ApolloCache.ObservableFragment<any>;

  // Unfortunately we forgot to update the use case of `from: null` on
  // useFragment in 4.0 to match `useSuspenseFragment`. As such, we need to
  // fallback to data: {} with complete: false when `from` is `null` to maintain
  // backwards compatibility. We should plan to change this in v5.
  const getSnapshot = React.useCallback(
    () => (from === null ? nullResult : observable.getCurrentResult()),
    [from, observable]
  );

  return useSyncExternalStore(
    React.useCallback(
      (update) => {
        let lastTimeout = 0;
        const subscription = observable.subscribe({
          next: () => {
            // If we get another update before we've re-rendered, bail out of
            // the update and try again. This ensures that the relative timing
            // between useQuery and useFragment stays roughly the same as
            // fixed in https://github.com/apollographql/apollo-client/pull/11083
            clearTimeout(lastTimeout);
            lastTimeout = setTimeout(update) as any;
          },
        });

        return () => {
          subscription.unsubscribe();
          clearTimeout(lastTimeout);
        };
      },
      [observable]
    ),
    getSnapshot,
    getSnapshot
  );
}

const nullResult = Object.freeze({
  data: {},
  dataState: "partial",
  complete: false,
}) as useFragment.Result<any>;
