import type { DocumentNode, FieldNode } from "graphql";

import type { OperationVariables } from "@apollo/client";
import type { Incremental } from "@apollo/client/incremental";
import type {
  Reference,
  StoreObject,
  StoreValue,
} from "@apollo/client/utilities";
import type {
  ExtensionsWithStreamInfo,
  handleIncrementalSymbol,
  RemoveIndexSignature,
  rootFragmentVariablesSymbol,
  StreamInfoTrie,
} from "@apollo/client/utilities/internal";

import type { ApolloCache, Transaction } from "../core/cache.js";
import type {
  AllFieldsModifier,
  CanReadFunction,
  Modifiers,
  ToReferenceFunction,
} from "../core/types/common.js";

import type { FieldValueGetter } from "./entityStore.js";
import type { FragmentRegistryAPI } from "./fragmentRegistry.js";
import type { InMemoryCache } from "./inMemoryCache.js";
import type {
  FieldMergeFunction,
  KeyFieldsFunction,
  PossibleTypesMap,
  StorageType,
  TypePolicies,
} from "./policies.js";

export type { Reference, StoreObject, StoreValue };

export interface IdGetterObj extends Object {
  __typename?: string;
  id?: string;
  _id?: string;
}

export declare type IdGetter = (value: IdGetterObj) => string | undefined;

/**
 * This is an interface used to access, set and remove
 * StoreObjects from the cache
 */
export interface NormalizedCache {
  has(dataId: string): boolean;
  get(dataId: string, fieldName: string): StoreValue;

  // The store.merge method allows either argument to be a string ID, but
  // the other argument has to be a StoreObject. Either way, newer fields
  // always take precedence over older fields.
  merge(olderId: string, newerObject: StoreObject): void;
  merge(olderObject: StoreObject, newerId: string): void;

  modify<Entity extends Record<string, any>>(
    dataId: string,
    fields: Modifiers<Entity> | AllFieldsModifier<Entity>,
    exact: boolean
  ): boolean;
  delete(dataId: string, fieldName?: string): boolean;
  clear(): void;

  // non-Map elements:
  /**
   * returns an Object with key-value pairs matching the contents of the store
   */
  toObject(): NormalizedCacheObject;
  /**
   * replace the state of the store
   */
  replace(newData: NormalizedCacheObject): void;

  /**
   * Retain (or release) a given root ID to protect (or expose) it and its
   * transitive child entities from (or to) garbage collection. The current
   * retainment count is returned by both methods. Note that releasing a root
   * ID does not cause that entity to be garbage collected, but merely removes
   * it from the set of root IDs that will be considered during the next
   * mark-and-sweep collection.
   */
  retain(rootId: string): number;
  release(rootId: string): number;

  getFieldValue: FieldValueGetter;
  toReference: ToReferenceFunction;
  canRead: CanReadFunction;

  getStorage(
    idOrObj: string | StoreObject,
    ...storeFieldNames: (string | number)[]
  ): StorageType;
}

/**
 * This is a normalized representation of the Apollo query result cache. It consists of
 * a flattened representation of query result trees.
 */
export interface NormalizedCacheObject {
  __META?: {
    // Well-known singleton IDs like ROOT_QUERY and ROOT_MUTATION are
    // always considered to be root IDs during cache.gc garbage
    // collection, but other IDs can become roots if they are written
    // directly with cache.writeFragment or retained explicitly with
    // cache.retain. When such IDs exist, we include them in the __META
    // section so that they can survive cache.{extract,restore}.
    extraRootIds: string[];
  };
  [dataId: string]: StoreObject | undefined;
}

export type OptimisticStoreItem = {
  id: string;
  data: NormalizedCacheObject;
  transaction: Transaction;
};

export type ReadQueryOptions = {
  /**
   * The Apollo Client store object.
   */
  store: NormalizedCache;
  /**
   * A parsed GraphQL query document.
   */
  query: DocumentNode;
  variables?: Object;
  previousResult?: any;
  rootId?: string;
  config?: ApolloReducerConfig;
};

/** @internal */
export interface DiffIncrementalInfo {
  streamInfo?: StreamInfoTrie;
  isDeferPending?: (
    path: Incremental.Path,
    label: string | undefined
  ) => boolean;
}

export interface WithHandleIncremental {
  [handleIncrementalSymbol]?: DiffIncrementalInfo | undefined;
}

export type DiffQueryAgainstStoreOptions = ReadQueryOptions & {
  [rootFragmentVariablesSymbol]?: OperationVariables;
  returnPartialData?: boolean;
};

export type ApolloReducerConfig = {
  dataIdFromObject?: KeyFieldsFunction;
};

export interface InputObjectConfig {
  fields: Record<string, string>;
}

export interface InputObjectsOption {
  [inputObjectName: string]: InputObjectConfig;
}

export type InMemoryCacheConfig = ApolloReducerConfig & {
  resultCaching?: boolean;
  possibleTypes?: PossibleTypesMap;
  typePolicies?: TypePolicies;
  fragments?: FragmentRegistryAPI;
  inputObjects?: InputObjectsOption;
} & ({} extends InMemoryCache.ScalarsOption ?
    InMemoryCache.ScalarsOption extends Record<string, never> ?
      {
        scalars?: Record<
          string,
          `Scalar types must be declared in ApolloCache.Scalars before usage. See https://www.apollographql.com/docs/react/data/typescript#declaring-scalar-types.`
        >;
      }
    : { scalars?: InMemoryCache.ScalarsOption }
  : { scalars: InMemoryCache.ScalarsOption });

export interface MergeInfo {
  field: FieldNode;
  typename: string | undefined;
  merge: FieldMergeFunction;
  path: Array<string | number>;
  variables: OperationVariables | undefined;
}

export interface MergeTree {
  info?: MergeInfo;
  map: Map<string | number, MergeTree>;
}

export interface ReadMergeModifyContext {
  store: NormalizedCache;
  // The operation variables.
  variables?: OperationVariables;
  // The variables in scope for the current selection set. This is the same as
  // variables except in fragments that have arguments.
  variablesScope?: OperationVariables;
  // A serialized version of variablesScope and variables.
  varString?: VarString;
  extensions?: ExtensionsWithStreamInfo;
  isDeferPending?: (
    path: Incremental.Path,
    label: string | undefined
  ) => boolean;
}

type ListOf<T extends string> = `[${T}]`;

type NestedScalarName<T extends string> =
  | T
  | ListOf<T>
  | ListOf<ListOf<T>>
  | ListOf<ListOf<ListOf<T>>>
  | ListOf<ListOf<ListOf<ListOf<T>>>>;

export type KnownScalars = RemoveIndexSignature<ApolloCache.Scalars>;

export type ScalarType =
  | NestedScalarName<keyof KnownScalars & string>
  | (string extends keyof ApolloCache.Scalars ? string & {} : never);

declare const varStringBrand: unique symbol;

/** @internal */
export type VarString = string & { readonly [varStringBrand]: true };
