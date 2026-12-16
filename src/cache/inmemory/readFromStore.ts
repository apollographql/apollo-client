import { equal } from "@wry/equality";
import { Trie } from "@wry/trie";
import type {
  DocumentNode,
  FieldNode,
  FragmentSpreadNode,
  SelectionNode,
  SelectionSetNode,
} from "graphql";
import { Kind } from "graphql";
import type { OptimisticWrapperFunction } from "optimism";
import { wrap } from "optimism";

import type { OperationVariables } from "@apollo/client";
import type { Reference, StoreObject } from "@apollo/client/utilities";
import {
  addTypenameToDocument,
  cacheSizes,
  isReference,
} from "@apollo/client/utilities";
import { __DEV__ } from "@apollo/client/utilities/environment";
import type {
  FragmentInfo,
  FragmentMap,
  FragmentMapFunction,
  ObjectWithFragmentInfo,
  StreamInfoTrie,
} from "@apollo/client/utilities/internal";
import {
  compact,
  DeepMerger,
  fragmentInfoSymbol,
  getDefaultValues,
  getDirectiveArgValue,
  getFragmentFromSelection,
  getFragmentScope,
  getFragmentVariables,
  getMainDefinition,
  getQueryDefinition,
  handleIncrementalSymbol,
  isArray,
  isDeferredFragment,
  isField,
  isNonEmptyObject,
  isNonNullObject,
  isStreamField,
  makeReference,
  maybeDeepFreeze,
  mergeDeepArray,
  missingTreeSymbol,
  resultKeyNameFromField,
  rootFragmentVariablesSymbol,
  shouldInclude,
} from "@apollo/client/utilities/internal";
import {
  invariant,
  newInvariantError,
} from "@apollo/client/utilities/invariant";

import { defaultCacheSizes } from "../../utilities/caching/sizes.js";
import type { Cache } from "../core/types/Cache.js";
import type { MissingTree } from "../core/types/common.js";
import { MissingFieldError } from "../core/types/common.js";

import {
  maybeDependOnExistenceOfEntity,
  supportsResultCaching,
} from "./entityStore.js";
import {
  extractFragmentContext,
  getTypenameFromStoreObject,
  makeVarString,
} from "./helpers.js";
import type { InMemoryCache } from "./inMemoryCache.js";
import type { Policies } from "./policies.js";
import type {
  DiffIncrementalInfo,
  DiffQueryAgainstStoreOptions,
  InMemoryCacheConfig,
  NormalizedCache,
  ReadMergeModifyContext,
} from "./types.js";

type DataState =
  // no data
  | "empty"
  // at least 1 non-deferred field is partial
  | "partial"
  // at least 1 defer boundary is partial. All non-incremental fields complete
  | "deferPartial"
  // at least 1 stream boundary is partial. All non-incremental fields complete
  | "streamPartial"
  // All defer boundaries are complete or empty (but not partial) or all stream
  // boundaries are complete (but not partial)
  | "streaming"
  // All fields have data
  | "complete";

interface ReadContext extends ReadMergeModifyContext {
  query: DocumentNode;
  policies: Policies;
  fragmentMap: FragmentMap;
  lookupFragment: FragmentMapFunction;
  streamInfo?: StreamInfoTrie;
}

type ExecResult<R = any> = {
  result: R;
  dataState: DataState;
  partialBoundaries: PartialBoundaries;
  // Keep the raw diagnostics outside deepFreeze's string-keyed traversal.
  [missingTreeSymbol]?: ComparableFields | string;
};

type MissingLeaf = [field: string, parent: StoreObject | Reference | undefined];
type MissingNode = string | MissingLeaf | ComparableFields;
type ComparableMissing = MissingNode | MissingContributions;
interface MissingContributions {
  // "$parts" cannot collide with a GraphQL response key. Equality compares
  // these ordered contributions and skips the symbol-keyed cached merge.
  $parts: ComparableMissing[];
  [resolvedMissing]?: MissingNode;
}
const resolvedMissing = Symbol("resolvedMissing");
interface ComparableFields {
  [key: string]: ComparableMissing;
  [firstMissingKey]?: string | number;
  [denseLength]?: number;
  [publicView]?: MissingTree;
  [viewTarget]?: MissingTarget;
  [parentDescription]?: { parent: MissingLeaf[1]; text: string };
}
const firstMissingKey = Symbol("firstMissingKey");
const denseLength = Symbol("denseLength");
const publicView = Symbol("publicView");
const viewTarget = Symbol("viewTarget");
const parentDescription = Symbol("parentDescription");

interface MissingTarget {
  fields: Record<PropertyKey, MissingTree | typeof unreadMissing>;
  pending: { count: number };
}

type PruneResult<R = any> = {
  result: R;
  dataState: DataState;
};

type ExecSelectionSetOptions = {
  selectionSet: SelectionSetNode;
  objectOrReference: StoreObject | Reference;
  enclosingRef: Reference;
  context: ReadContext;
};

type ExecSubSelectedArrayOptions = {
  field: FieldNode;
  array: readonly any[];
  enclosingRef: Reference;
  context: ReadContext;
};

type PruneSelectionSetOptions = {
  selectionSet: SelectionSetNode;
  context: ReadContext;
  path: Array<string | number>;
  data: any;
  boundaries: PartialBoundaries | undefined;
};

type PruneArrayOptions = {
  field: FieldNode;
  context: ReadContext;
  path: Array<string | number>;
  array: any[];
  boundaries: PartialBoundaries | undefined;
};

interface StoreReaderConfig {
  cache: InMemoryCache;
  fragments?: InMemoryCacheConfig["fragments"];
}

// Arguments type after keyArgs translation.
type ExecSelectionSetKeyArgs = [
  SelectionSetNode,
  StoreObject | Reference,
  ReadMergeModifyContext,
];

function execSelectionSetKeyArgs(
  options: ExecSelectionSetOptions
): ExecSelectionSetKeyArgs {
  return [options.selectionSet, options.objectOrReference, options.context];
}

export class StoreReader {
  // cached version of executeSelectionSet
  private executeSelectionSet: OptimisticWrapperFunction<
    [ExecSelectionSetOptions], // Actual arguments tuple type.
    ExecResult, // Actual return type.
    ExecSelectionSetKeyArgs
  >;

  // cached version of executeSubSelectedArray
  private executeSubSelectedArray: OptimisticWrapperFunction<
    [ExecSubSelectedArrayOptions],
    ExecResult<any>,
    [ExecSubSelectedArrayOptions]
  >;

  private prunePartialStreamArray: OptimisticWrapperFunction<
    [PruneArrayOptions],
    PruneResult
  >;
  private prunePartialBoundaries: OptimisticWrapperFunction<
    [PruneSelectionSetOptions],
    PruneResult
  >;

  private config: {
    cache: InMemoryCache;
    fragments?: InMemoryCacheConfig["fragments"];
  };

  private knownResults = new WeakMap<Record<string, any>, SelectionSetNode>();

  private keyMaker = new Trie();

  constructor(config: StoreReaderConfig) {
    this.config = config;

    // memoized functions in this class will be "garbage-collected"
    // by recreating the whole `StoreReader` in
    // `InMemoryCache.resetResultsCache`
    // (triggered from `InMemoryCache.gc` with `resetResultCache: true`)
    this.executeSelectionSet = wrap(
      (options) => {
        const peekArgs = execSelectionSetKeyArgs(options);

        const other = this.executeSelectionSet.peek(...peekArgs);

        if (other) {
          // If we previously read this result with canonization enabled, we can
          // return that canonized result as-is.
          return other;
        }

        maybeDependOnExistenceOfEntity(
          options.context.store,
          options.enclosingRef.__ref
        );

        // Finally, if we didn't find any useful previous results, run the real
        // execSelectionSetImpl method with the given options.
        return this.execSelectionSetImpl(options);
      },
      {
        max:
          cacheSizes["inMemoryCache.executeSelectionSet"] ||
          defaultCacheSizes["inMemoryCache.executeSelectionSet"],
        keyArgs: execSelectionSetKeyArgs,
        // Note that the parameters of makeCacheKey are determined by the
        // array returned by keyArgs.
        makeCacheKey(selectionSet, parent, context) {
          if (supportsResultCaching(context.store)) {
            return context.store.makeCacheKey(
              selectionSet,
              isReference(parent) ? parent.__ref : parent,
              context.varString
            );
          }
        },
      }
    );

    this.executeSubSelectedArray = wrap(
      (options: ExecSubSelectedArrayOptions) => {
        maybeDependOnExistenceOfEntity(
          options.context.store,
          options.enclosingRef.__ref
        );
        return this.execSubSelectedArrayImpl(options);
      },
      {
        max:
          cacheSizes["inMemoryCache.executeSubSelectedArray"] ||
          defaultCacheSizes["inMemoryCache.executeSubSelectedArray"],
        makeCacheKey({ field, array, context }) {
          if (supportsResultCaching(context.store)) {
            return context.store.makeCacheKey(field, array, context.varString);
          }
        },
      }
    );

    this.prunePartialBoundaries = wrap(
      (options) => this.prunePartialBoundariesImpl(options),
      {
        max:
          cacheSizes["inMemoryCache.prunePartialBoundaries"] ||
          defaultCacheSizes["inMemoryCache.prunePartialBoundaries"],
        makeCacheKey: ({ boundaries, context, selectionSet }) => {
          if (supportsResultCaching(context.store)) {
            return this.keyMaker.lookup(
              selectionSet,
              boundaries,
              context.streamInfo,
              context.isDeferPending
            );
          }
        },
      }
    );

    this.prunePartialStreamArray = wrap(
      (options) => {
        const { field, context, path } = options;

        if (isStreamField(field, context.variablesScope)) {
          context.streamInfo?.lookupArray(path).state.depend();
        }

        return this.prunePartialStreamArrayImpl(options);
      },
      {
        max:
          cacheSizes["inMemoryCache.prunePartialStreamArray"] ||
          defaultCacheSizes["inMemoryCache.prunePartialStreamArray"],
        makeCacheKey: ({ field, context, boundaries }) => {
          if (supportsResultCaching(context.store)) {
            return this.keyMaker.lookup(
              field,
              boundaries,
              context.streamInfo,
              context.isDeferPending
            );
          }
        },
      }
    );
  }

  /**
   * Given a store and a query, return as much of the result as possible and
   * identify if any data was missing from the store.
   */
  public diffQueryAgainstStore<T>(
    options: DiffQueryAgainstStoreOptions & {
      [handleIncrementalSymbol]: DiffIncrementalInfo | undefined;
    }
  ): Cache.InternalDiffResultWithDataState<T>;

  public diffQueryAgainstStore<T>(
    options: DiffQueryAgainstStoreOptions
  ): Cache.DiffResult<T>;

  public diffQueryAgainstStore<T>({
    store,
    query,
    rootId = "ROOT_QUERY",
    variables,
    returnPartialData = true,
    [rootFragmentVariablesSymbol]: rootFragmentVariables,
    ...options
  }: DiffQueryAgainstStoreOptions & {
    [handleIncrementalSymbol]?: DiffIncrementalInfo;
    [rootFragmentVariablesSymbol]?: OperationVariables;
  }): Cache.DiffResult<T> & {
    dataState?: "empty" | "partial" | "streaming" | "complete";
  } {
    const returnIncremental = Object.hasOwn(options, handleIncrementalSymbol);
    const policies = this.config.cache.policies;

    variables = compact(getDefaultValues(getQueryDefinition(query)), variables);

    const rootRef = makeReference(rootId);
    const context: ReadContext = {
      store,
      query,
      policies,
      variables,
      variablesScope: rootFragmentVariables ?? variables,
      varString: makeVarString({ variables, scope: rootFragmentVariables }),
      ...extractFragmentContext(query, this.config.fragments),
      ...options[handleIncrementalSymbol],
    };
    let execResult = this.executeSelectionSet({
      selectionSet: getMainDefinition(query).selectionSet,
      objectOrReference: rootRef,
      enclosingRef: rootRef,
      context,
    });

    // Since executeSelectionSet doesn't know about returnPartialData, we need
    // to perform a 2nd pass over the result to prune any fields inside
    // partial defer boundaries. The "deferPartial" data state tells us that the
    // only part of the result that contributed to its partiality is data inside
    // a defer boundary.
    if (returnIncremental && shouldPrune(execResult, context)) {
      const pruned = this.prunePartialBoundaries({
        selectionSet: getMainDefinition(query).selectionSet,
        data: execResult.result,
        boundaries: execResult.partialBoundaries,
        context,
        path: [],
      });
      const changed = execResult.result !== pruned.result;
      // It's possible that pruning didn't actually change the result which can
      // happen if a defer boundary is misclassified as "deferPartial" instead
      // of "streaming" (sibling defer boundaries with overlapping selection
      // sets, one of which is complete). In this case, pruning corrects the
      // dataState to streaming instead of leaving it as partial. If we tolerate
      // partial results and pruning changed the result by dropping fields, then
      // we want to keep the original execResult which contains the partial
      // data.
      if (!changed || !returnPartialData) {
        // Omit the diagnostic since pruning puts it in a state that doesn't
        // report missing fields.
        execResult = {
          result: pruned.result,
          partialBoundaries: execResult.partialBoundaries,
          dataState: pruned.dataState,
        };
      }
    }

    let { result, dataState, [missingTreeSymbol]: missing } = execResult;
    // Evaluate this condition before we start mucking with dataState for the
    // publicly returned value
    const includeMissing =
      !!missing &&
      // We don't need to report missing fields inside defer boundaries since
      // the "streaming" dataState tells us that the only missing fields in
      // the object is inside a defer boundary.
      (dataState !== "streaming" || !returnIncremental);

    // If we get all root @defer boundaries with an empty result, report it as
    // empty instead of streaming.
    if (dataState === "streaming" && Object.keys(result).length === 0) {
      dataState = "empty";
    }

    let missingError: MissingFieldError | undefined;

    if (
      dataState === "deferPartial" ||
      dataState === "streamPartial" ||
      (dataState === "streaming" && !returnIncremental)
    ) {
      dataState = "partial";
    }

    if (dataState === "partial" && !returnPartialData) {
      dataState = "empty";
    }

    const complete = dataState === "complete";
    const keepResult =
      complete ||
      dataState === "streaming" ||
      (returnPartialData && Object.keys(result).length);

    const thisReader = this;
    const diffResult = {
      result: keepResult ? result : null,
      complete,
      get missing() {
        if (includeMissing && !missingError) {
          missingError = new MissingFieldError("", "", query, variables);
          // Both properties keep the same view for the lifetime of this error.
          let view: MissingTree | undefined;
          const tree = {
            get: () => (view ??= thisReader.missingView(missing)),
          };
          Object.defineProperty(missingError, "missing", tree);
          Object.defineProperty(missingError, "path", tree);
          Object.defineProperty(missingError, missingTreeSymbol, {
            value: missing,
          });
          let message: string | undefined;
          Object.defineProperty(missingError, "message", {
            get: () => (message ??= thisReader.firstMissing(missing)),
          });
        }
        return missingError;
      },
    } as Cache.DiffResult<T>;

    if (returnIncremental) {
      (diffResult as Cache.InternalDiffResultWithDataState<T>).dataState =
        dataState;
    }

    return diffResult;
  }

  public isFresh(
    result: Record<string, any>,
    parent: StoreObject | Reference,
    selectionSet: SelectionSetNode,
    context: ReadMergeModifyContext
  ): boolean {
    if (
      supportsResultCaching(context.store) &&
      this.knownResults.get(result) === selectionSet
    ) {
      const latest = this.executeSelectionSet.peek(
        selectionSet,
        parent,
        context
      );
      if (latest && result === latest.result) {
        return true;
      }
    }
    return false;
  }

  // Uncached version of executeSelectionSet.
  private execSelectionSetImpl(
    {
      selectionSet,
      objectOrReference,
      enclosingRef,
      context,
    }: ExecSelectionSetOptions,
    fragmentMissing?: ComparableFields
  ): ExecResult {
    if (
      isReference(objectOrReference) &&
      !context.policies.rootTypenamesById[objectOrReference.__ref] &&
      !context.store.has(objectOrReference.__ref)
    ) {
      return {
        result: {},
        dataState: "empty",
        [missingTreeSymbol]: `Dangling reference to missing ${objectOrReference.__ref} object`,
        partialBoundaries: new PartialBoundaries(),
      };
    }

    const { variablesScope, policies, store } = context;
    const typename = store.getFieldValue<string>(
      objectOrReference,
      "__typename"
    );

    const objectsToMerge: Record<string, any>[] = [];
    let dataState: DataState | undefined;
    let missing = fragmentMissing;
    const partialBoundaries = new PartialBoundaries();

    if (typeof typename === "string" && !policies.rootIdsByTypename[typename]) {
      // Ensure we always include a default value for the __typename
      // field, if we have one. Note that this field can be overridden by other
      // merged objects.
      objectsToMerge.push({ __typename: typename });
    }

    function handleMissing<T>(result: ExecResult<T>, resultName: string) {
      const childMissing = result[missingTreeSymbol];
      if (childMissing !== undefined) {
        addMissing((missing ??= Object.create(null)), resultName, childMissing);
      }
      return result;
    }

    let fragments: FragmentInfo["fragments"] | undefined;
    let hasFragmentSpread = false;
    const workSet = new Set(selectionSet.selections);

    workSet.forEach((selection) => {
      // Omit fields with directives @skip(if: <truthy value>) or
      // @include(if: <falsy value>).
      if (!shouldInclude(selection, variablesScope)) return;

      if (isField(selection)) {
        let fieldValue = policies.readField(
          {
            fieldName: selection.name.value,
            field: selection,
            variables: context.variablesScope,
            from: objectOrReference,
          },
          context
        );

        const resultName = resultKeyNameFromField(selection);

        if (fieldValue === void 0) {
          if (!addTypenameToDocument.added(selection)) {
            addMissing((missing ??= Object.create(null)), resultName, [
              selection.name.value,
              objectOrReference,
            ]);

            dataState = mergeDataState(dataState, "empty");
          }
        } else if (isArray(fieldValue)) {
          if (fieldValue.length > 0) {
            const execResult = handleMissing(
              this.executeSubSelectedArray({
                field: selection,
                array: fieldValue,
                enclosingRef,
                context,
              }),
              resultName
            );

            fieldValue = execResult.result;
            dataState = mergeDataState(dataState, execResult.dataState);
            partialBoundaries.set(resultName, execResult.partialBoundaries);
          } else {
            dataState = mergeDataState(dataState, "complete");
          }
        } else if (!selection.selectionSet) {
          // Auto-inserted __typename should not affect dataState (see empty
          // @defer boundaries, which must stay "empty" → parent "streaming").
          if (!addTypenameToDocument.added(selection)) {
            dataState = mergeDataState(dataState, "complete");
          }
        } else if (fieldValue != null) {
          if (__DEV__) {
            const fieldName = selection.name.value;

            if (typename) {
              const policy = policies["getFieldPolicy"](typename, fieldName);

              if (policy?.scalar) {
                invariant.warn(
                  "The field policy for '%s' is configured with the '%s' scalar, but the field is not a scalar field because it contains a selection set. The field value remains unchanged.",
                  `${typename}.${fieldName}`,
                  policy.scalar
                );
              }
            }
          }
          // In this case, because we know the field has a selection set,
          // it must be trying to query a GraphQLObjectType, which is why
          // fieldValue must be != null.
          const execResult = handleMissing(
            this.executeSelectionSet({
              selectionSet: selection.selectionSet,
              objectOrReference: fieldValue as StoreObject | Reference,
              enclosingRef: isReference(fieldValue) ? fieldValue : enclosingRef,
              context,
            }),
            resultName
          );

          fieldValue = execResult.result;
          partialBoundaries.set(resultName, execResult.partialBoundaries);

          // If the object's fields resolved to an "empty" dataState (e.g. no
          // field resolved with a non-undefined value), but the fieldValue
          // object itself is present, this object should be considered
          // partial instead of empty. This also ensures defer boundaries that
          // select this object remain as partial defer boundaries rather than
          // mistakenly get reported as streaming. This is especially necessary
          // when combined with GraphQL Codegen which generates its type and
          // relies on the outer object to be absent when its fields haven't
          // streamed in. Reporting the defer boundary as "streaming" instead of
          // "partial" would otherwise have the potential to cause runtime
          // crashes since the runtime values and types would not line up
          // properly (types expect object to be undefined, but its instead
          // present without its fields)
          dataState = mergeDataState(
            dataState,
            execResult.dataState === "empty" ? "partial" : execResult.dataState
          );
        }

        if (fieldValue !== void 0) {
          objectsToMerge.push({ [resultName]: fieldValue });
        }
      } else {
        const fragment = getFragmentFromSelection(
          selection,
          context.lookupFragment
        );

        if (!fragment && selection.kind === Kind.FRAGMENT_SPREAD) {
          throw newInvariantError(`No fragment named %s`, selection.name.value);
        }

        if (fragment && policies.fragmentMatches(fragment, typename)) {
          let fragmentContext = context;

          if (
            selection.kind === Kind.FRAGMENT_SPREAD &&
            fragment.kind === Kind.FRAGMENT_DEFINITION
          ) {
            const fragmentVariables = getFragmentVariables(selection, {
              fragment,
              scope: context.variablesScope,
            });

            const isRoot = isFragmentRoot(selection);

            if (!isRoot) {
              hasFragmentSpread = true;
            }

            if (
              !isRoot &&
              fragmentVariables &&
              // Always add an empty fragmentVariables if operation variables
              // are non-empty. If operation variables are non-empty, we can
              // omit fragment variables from the symbol so that we can omit
              // the symbol altogether if no fragments include variables. This
              // only works when operation variables are empty, otherwise the
              // fallback variablesScope in diffQueryAgainstStore will be wrong.
              (isNonEmptyObject(context.variables) ||
                isNonEmptyObject(fragmentVariables))
            ) {
              fragments ||= {};
              fragments[fragment.name.value] = { variables: fragmentVariables };
            }

            if (isMaskedSpread(selection)) {
              return;
            }

            const variablesScope = getFragmentScope(selection, {
              fragment,
              variables: context.variables,
              parentScope: context.variablesScope,
            });

            if (variablesScope !== context.variablesScope) {
              fragmentContext = {
                ...fragmentContext,
                variablesScope,
                varString: makeVarString({
                  variables: context.variables,
                  scope: variablesScope,
                }),
              };
            }
          }

          const isDeferBoundary = isDeferredFragment(
            selection,
            context.variablesScope
          );
          // Prior to 4.3, this branch just flattened the fragment's
          // selectionSet into the existing workSet so that it continued
          // iterating as if the fragment didn't exist. The cache is
          // incremental aware as of 4.3 and as such, we need to resolve the
          // per-fragment selection set so that we can properly strip partial
          // defer fragment data when returnPartialData is false. We need to
          // call execSelectionSetImpl directly (non-cached version) so that we
          // scope the dataState correctly for its fields. Using the cached
          // executeSelectionSet can result in cache poisoning when combined
          // with the fragment registry where it might cache either a) an error
          // thrown when a registered fragment references a named fragment that
          // the query is expected to supply and doesn't or b) resolve to the
          // wrong data result when combined with queries that provide different
          // implementations of the same fragment (see inmemory/fragmentRegistry and
          // cache.diff/incremental tests which provide guards against this
          // behavior).
          // A fragment contributes at the same response path as its parent.
          const execResult = this.execSelectionSetImpl(
            {
              selectionSet: fragment.selectionSet,
              objectOrReference,
              enclosingRef,
              context: fragmentContext,
            },
            (missing ??= Object.create(null))
          );
          const { result, dataState: nextDataState } = execResult;

          partialBoundaries.merge(execResult.partialBoundaries);

          if (result !== void 0) {
            objectsToMerge.push(result);
          }

          if (
            isDeferBoundary &&
            (nextDataState === "partial" || nextDataState === "empty")
          ) {
            partialBoundaries.add(selection);
          }

          dataState = mergeDataState(
            dataState,
            isDeferBoundary ?
              nextDataState === "empty" ? "streaming"
              : nextDataState === "partial" ? "deferPartial"
              : nextDataState
            : nextDataState
          );
        }
      }
    });

    dataState ||= "complete";

    let result = mergeDeepArray(objectsToMerge, { includeSymbols: true });

    const childFragments = (result as ObjectWithFragmentInfo)[
      fragmentInfoSymbol
    ]?.fragments;

    if (
      childFragments ||
      fragments ||
      (hasFragmentSpread && isNonEmptyObject(context.variables))
    ) {
      // Always copy since `result` might be a frozen fragment result when
      // `objectsToMerge` contains a single object.
      result = {
        ...result,
        [fragmentInfoSymbol]: {
          operationVariables: context.variables ?? {},
          fragments: { ...childFragments, ...fragments },
        } satisfies FragmentInfo,
      };
    }

    const finalResult: ExecResult = {
      result,
      dataState,
      partialBoundaries,
    };
    if (!fragmentMissing && missing?.[firstMissingKey] !== undefined) {
      finalResult[missingTreeSymbol] = missing;
    }
    const frozen = maybeDeepFreeze(finalResult);

    // Store this result with its selection set so that we can quickly
    // recognize it again in the StoreReader#isFresh method.
    if (frozen.result) {
      this.knownResults.set(frozen.result, selectionSet);
    }

    return frozen;
  }

  // Uncached version of executeSubSelectedArray.
  private execSubSelectedArrayImpl({
    field,
    array,
    enclosingRef,
    context,
  }: ExecSubSelectedArrayOptions): ExecResult {
    let dataState: DataState = "complete";
    let missing: ComparableFields | undefined;
    let missingCount = 0;
    const partialBoundaries = new PartialBoundaries();
    const isStreamed = isStreamField(field, context.variablesScope);

    function handleMissing<T>(childResult: ExecResult<T>, i: number): T {
      const childMissing = childResult[missingTreeSymbol];
      if (childMissing !== undefined) {
        if (!missing) {
          missing = {};
          missing[firstMissingKey] = i;
        }
        missing[i] = childMissing;
        ++missingCount;
      }
      return childResult.result;
    }

    if (field.selectionSet) {
      array = array.filter(
        (item) => item === undefined || context.store.canRead(item)
      );
    }

    array = array.map((item, i) => {
      // null value in array
      if (item === null) {
        return null;
      }

      let execResult: ExecResult | undefined;

      // This is a nested array, recurse
      if (isArray(item)) {
        execResult = this.executeSubSelectedArray({
          field,
          array: item,
          enclosingRef,
          context,
        });
      } else if (field.selectionSet) {
        execResult = this.executeSelectionSet({
          selectionSet: field.selectionSet,
          objectOrReference: item,
          enclosingRef: isReference(item) ? item : enclosingRef,
          context,
        });
      }

      if (execResult) {
        const { dataState: nextDataState } = execResult;

        partialBoundaries.set(
          i,
          nextDataState === "partial" ?
            // avoid mutating the execResult partialBoundaries object
            execResult.partialBoundaries.clone().add(field)
          : execResult.partialBoundaries
        );

        dataState = mergeDataState(
          dataState,
          isStreamed ?
            nextDataState === "partial" ?
              "streamPartial"
            : nextDataState
          : nextDataState
        );

        return handleMissing(execResult, i);
      }

      if (__DEV__) {
        assertSelectionSetForIdValue(context.store, field, item);
      }

      return item;
    });

    const result: ExecResult = {
      result: array,
      dataState,
      partialBoundaries,
    };
    if (missing) {
      if (missingCount === array.length) missing[denseLength] = missingCount;
      result[missingTreeSymbol] = missing;
    }
    return result;
  }

  private prunePartialBoundariesImpl({
    boundaries,
    context,
    data,
    path,
    selectionSet,
  }: PruneSelectionSetOptions): PruneResult<any> {
    const { lookupFragment, policies } = context;

    if (data == null || !boundaries) {
      return { result: data, dataState: "complete" };
    }

    // `truncate` is only necessary for the Defer20220824 protocol. the
    // `arrayMerge` option can be removed when we stop supporting the old
    // protocol. See the comment below on array merging for more info.
    const merger = new DeepMerger({ arrayMerge: "truncate" });

    let changed = false;
    let dataState: DataState = "complete";
    const result: Record<string, any> = {};

    // __typename might not be part of the selection set, so preserve it when
    // available, otherwise it gets removed since it's never visited when
    // iterating the selection set.
    if (Object.hasOwn(data, "__typename")) {
      result.__typename = data.__typename;
    }

    const workSet = new Map(
      selectionSet.selections.map((selection) => [selection, context])
    );
    workSet.forEach((context, selection) => {
      const { variablesScope } = context;

      if (!shouldInclude(selection, variablesScope)) return;

      if (isField(selection)) {
        const resultName = resultKeyNameFromField(selection);

        if (!Object.hasOwn(data, resultName)) {
          return;
        }

        const fieldValue = data[resultName];

        if (Array.isArray(fieldValue)) {
          const pruned = this.prunePartialStreamArray({
            field: selection,
            array: fieldValue,
            boundaries: boundaries.getChild(resultName),
            context,
            path: path.concat(resultName),
          });

          changed ||= pruned.result !== fieldValue;
          const previous = result[resultName];
          let merged = merger.merge(previous, pruned.result);
          // The Defer20220824 protocol allows more than one selection of a
          // list field with `@stream` when the `@stream` arguments are the
          // same. Each selection can prune the list to a different length, so
          // we keep the shortest length. The `truncate` option of the merger
          // handles a shorter later visit, and this check handles a shorter
          // earlier visit. GraphQL 17 rejects any overlapping `@stream` field,
          // so all visits give the same length. When we no longer support the
          // older protocol, we can remove this check and the `truncate` option,
          // and simplify to:
          // result[resultName] = merger.merge(result[resultName], pruned.result);
          if (previous && previous.length < merged.length) {
            merged = merged.slice(0, previous.length);
          }
          result[resultName] = merged;
          dataState = mergeDataState(dataState, pruned.dataState);
        } else if (!selection.selectionSet) {
          result[resultName] = fieldValue;
        } else {
          const pruned = this.prunePartialBoundaries({
            data: fieldValue,
            selectionSet: selection.selectionSet,
            boundaries: boundaries.getChild(resultName),
            context,
            path: path.concat(resultName),
          });

          changed ||= pruned.result !== fieldValue;
          dataState = mergeDataState(dataState, pruned.dataState);

          // A response key can be selected by more than one selection (e.g. a
          // field and an overlapping fragment), so merge their kept fields.
          result[resultName] =
            Object.hasOwn(result, resultName) ?
              merger.merge(result[resultName], pruned.result)
            : pruned.result;
        }

        return;
      }

      // Note: we do NOT set `changed` to true anywhere in this branch of the
      // conditional, despite the fact that we might have encountered a
      // partial @defer boundary. Dropping a fragment does not guarantee keys
      // are actually dropped which can happen when overlapping sibling
      // selections contribute to the construction of the object. The final
      // Object.keys(result).length check actually detects whether keys were
      // dropped or not.

      const fragment = getFragmentFromSelection(selection, lookupFragment);
      let prune = false;

      if (
        context.isDeferPending &&
        isDeferredFragment(selection, variablesScope)
      ) {
        const directive = selection.directives?.find(
          (d) => d.name.value === "defer"
        );
        const label =
          directive && getDirectiveArgValue(directive, "label", Kind.STRING);

        prune = context.isDeferPending(path, label);
      }

      if (fragment && policies.fragmentMatches(fragment, data.__typename)) {
        if (boundaries.has(selection) || prune) {
          dataState = mergeDataState(dataState, "streaming");
        } else {
          let fragmentContext = context;

          if (
            selection.kind === Kind.FRAGMENT_SPREAD &&
            fragment.kind === Kind.FRAGMENT_DEFINITION
          ) {
            const variablesScope = getFragmentScope(selection, {
              fragment,
              variables: context.variables,
              parentScope: context.variablesScope,
            });

            if (variablesScope !== context.variablesScope) {
              fragmentContext = { ...context, variablesScope };
            }
          }

          fragment.selectionSet.selections.forEach((selection) => {
            if (!workSet.has(selection)) {
              workSet.set(selection, fragmentContext);
            }
          });
        }
      }
    });

    if (Object.keys(result).length !== Object.keys(data).length) {
      changed = true;
    } else if (changed && boundaries.hasSelections()) {
      // Overlapping siblings may rebuild the same fields under a new object
      // identity (e.g. changed === true) after a partial @defer is skipped.
      // We perform a deep equality check to verify whether anything was
      // actually dropped by the partial @defer fragment.
      changed = !equal(result, data);
    }

    if (Object.hasOwn(data, fragmentInfoSymbol)) {
      (result as ObjectWithFragmentInfo)[fragmentInfoSymbol] = (
        data as ObjectWithFragmentInfo
      )[fragmentInfoSymbol];
    }

    return { result: changed ? result : data, dataState };
  }

  private prunePartialStreamArrayImpl({
    field,
    array,
    boundaries,
    context,
    path,
  }: PruneArrayOptions): PruneResult<any> {
    if (!boundaries) return { result: array, dataState: "complete" };

    let changed = false;
    let dataState: DataState = "complete";
    let pruned: any[] = [];

    const state = context.streamInfo?.peekArray(path)?.state;
    const length = Math.min(
      array.length,
      state?.truncate ? state.streamPosition : Number.MAX_SAFE_INTEGER
    );

    for (let i = 0; i < length; i++) {
      const item = array[i];

      let prunedResult: PruneResult<any> = {
        result: item,
        dataState: "complete",
      };
      const boundary = boundaries.getChild(i);

      if (boundary?.has(field)) {
        // The presence of streamInfo determines how we truncate partial
        // stream arrays. Stream info is only given to cache.diff during
        // in-flight requests so we want keep items in the array equal to the
        // total that have streamed in (this is represented by streamPosition
        // above). For all other cache reads, partial stream boundaries are
        // pruned back to an empty array.
        if (state) {
          state.truncate = true;
          pruned = pruned.slice(0, state.streamPosition);
        } else {
          pruned = [];
          dataState = "complete";
        }

        break;
      }

      if (Array.isArray(item)) {
        prunedResult = this.prunePartialStreamArray({
          field,
          array: item,
          boundaries: boundaries.getChild(i),
          context,
          path: path.concat(i),
        });
      } else if (field.selectionSet) {
        prunedResult = this.prunePartialBoundaries({
          data: item,
          selectionSet: field.selectionSet,
          boundaries: boundaries.getChild(i),
          context,
          path: path.concat(i),
        });
      }

      pruned.push(prunedResult.result);
      changed ||= prunedResult.result !== item;
      dataState = mergeDataState(dataState, prunedResult.dataState);
    }

    changed ||= pruned.length !== array.length;

    return { result: changed ? pruned : array, dataState };
  }

  private missingView(
    raw: ComparableFields | string,
    pending?: MissingTarget["pending"]
  ): MissingTree {
    if (typeof raw === "string") return raw;
    const cached = raw[publicView];
    if (cached) {
      const target = raw[viewTarget];
      return target && !target.pending.count ?
          (target.fields as MissingTree)
        : cached;
    }

    const first = raw[firstMissingKey]!;
    const keys = raw[denseLength] ?? Object.keys(raw);
    const count = typeof keys === "number" ? keys : keys.length;
    const single = typeof first === "string" && count === 1;
    if (single) {
      // The typical list item has one missing field and no proxies below it.
      const field = raw[first];
      // Repeated selections of the same missing field use its first message.
      const leaf =
        !Array.isArray(field) && isMissingContributions(field) ?
          field.$parts[0]
        : field;
      if (Array.isArray(leaf)) {
        return (raw[publicView] = singleMissing(first, () =>
          this.missingMessage(raw, leaf)
        ));
      }
    }

    // Count unread slots as we open branches. Once every slot is filled,
    // later diffs can use the targets without enumerating through proxies.
    pending ??= { count: 0 };
    pending.count += count;
    let fields: MissingTarget["fields"];
    if (typeof keys === "number") {
      fields = {};
      for (let i = 0; i < keys; ++i) fields[i] = unreadMissing;
    } else {
      fields = Object.create(null);
      for (const key of keys) fields[key] = unreadMissing;
      Object.setPrototypeOf(fields, Object.prototype);
    }
    const target = (raw[viewTarget] = { fields, pending });
    if (single) {
      return (raw[publicView] = singleMissing(first, () =>
        this.missingChild(raw, first, target)
      ));
    }

    // Preserve the identity of children already returned by this proxy.
    let exposed: Record<string, MissingTree> | undefined;
    return (raw[publicView] = new Proxy(fields, {
      get: (fields, key) => {
        const value = fields[key];
        const index = key as string;
        if (value !== unreadMissing) return exposed?.[index] ?? value;
        const child = this.missingChild(raw, index, target);
        if (child !== fields[index])
          (exposed ??= Object.create(null))[index] = child;
        return child;
      },
    }) as MissingTree);
  }

  private missingChild(
    raw: ComparableFields,
    key: string,
    target: MissingTarget
  ): MissingTree {
    const child = resolveMissing(raw[key]);
    let result: MissingTree;
    let nested: MissingTarget | undefined;
    if (Array.isArray(child)) {
      result = this.missingMessage(raw, child);
    } else {
      result = this.missingView(child, target.pending);
      if (typeof child !== "string") nested = child[viewTarget];
    }
    // A cached child from another diff can still have unread slots of its own.
    target.fields[key] =
      nested?.pending === target.pending ?
        (nested.fields as MissingTree)
      : result;
    --target.pending.count;
    return result;
  }

  private missingMessage(raw: ComparableFields, [field, parent]: MissingLeaf) {
    let description = raw[parentDescription];
    if (!description || description.parent !== parent) {
      raw[parentDescription] = description = {
        parent,
        text: missingFieldObjectDescription(parent, this.config.cache.policies),
      };
    }
    return `Can't find field '${field}' on ${description.text}`;
  }

  private firstMissing(raw: ComparableFields | string): string {
    // Reading the message alone need not build any public list or object.
    while (typeof raw !== "string") {
      const child = resolveMissing(raw[raw[firstMissingKey]!]);
      if (Array.isArray(child)) return this.missingMessage(raw, child);
      raw = child;
    }
    return raw;
  }
}

const singleState = Symbol("singleState");
const unreadMissing = Symbol("unreadMissing");

function singleMissing(key: string, read: () => MissingTree): MissingTree {
  const view = {};
  Object.defineProperty(view, singleState, { value: { read } });
  Object.defineProperty(view, key, { enumerable: true, get: readSingle });
  return view;
}

function readSingle(this: {
  [singleState]: { read?: () => MissingTree; value?: MissingTree };
}) {
  const state = this[singleState];
  if (state.read) {
    state.value = state.read();
    state.read = undefined;
  }
  return state.value!;
}

function addMissing(
  fields: ComparableFields,
  key: string,
  value: ComparableMissing
) {
  fields[firstMissingKey] ??= key;
  const previous = fields[key];
  if (previous === undefined) {
    // A group copied from a child must remain untouched by subsequent writes.
    fields[key] = isMissingContributions(value) ? { $parts: [value] } : value;
  } else if (isMissingContributions(previous)) {
    previous.$parts.push(value);
  } else {
    fields[key] = { $parts: [previous, value] };
  }
}

function isMissingContributions(
  value: ComparableMissing
): value is MissingContributions {
  return typeof value === "object" && Object.hasOwn(value, "$parts");
}

function resolveMissing(value: ComparableMissing): MissingNode {
  return isMissingContributions(value) ?
      (value[resolvedMissing] ??= mergeMissingBranches(value.$parts))
    : value;
}

function mergeMissingBranches(branches: ComparableMissing[]): MissingNode {
  const merged: ComparableFields = Object.create(null);
  let firstIndex: number | undefined;
  for (const contribution of branches) {
    const branch = resolveMissing(contribution);
    if (typeof branch === "string" || Array.isArray(branch)) return branch;
    const first = branch[firstMissingKey];
    if (typeof first === "number")
      firstIndex = Math.min(firstIndex ?? first, first);
    for (const key of Object.keys(branch)) addMissing(merged, key, branch[key]);
  }
  if (firstIndex !== undefined) merged[firstMissingKey] = firstIndex;
  return merged;
}

function assertSelectionSetForIdValue(
  store: NormalizedCache,
  field: FieldNode,
  fieldValue: any
) {
  if (!field.selectionSet) {
    const workSet = new Set([fieldValue]);
    workSet.forEach((value) => {
      if (isNonNullObject(value)) {
        invariant(
          !isReference(value),
          `Missing selection set for object of type %s returned for query field %s`,
          getTypenameFromStoreObject(store, value),
          field.name.value
        );
        Object.values(value).forEach(workSet.add, workSet);
      }
    });
  }
}

// We deliberately leave `returnPartialData` out of `executeSelectionSet`'s
// cache key. `isFresh` runs during writes and cannot provide a reliable value
// for this option, so including it would prevent a reliable cache hit.
//
// When `returnPartialData` is false, `diffQueryAgainstStore` prunes data from
// partial @defer boundaries after reading the cached result. `PartialBoundaries`
// records the selection paths needed for that pass, including empty nodes along
// a path. Overlapping non-deferred selections must still be rebuilt so fields
// contributed only by a partial deferred sibling are removed. The prune pass
// can then skip unrelated result branches.
class PartialBoundaries {
  private selections = new Set<SelectionNode>();
  private children = new Map<string | number, PartialBoundaries>();

  add(selection: SelectionNode) {
    this.selections.add(selection);

    return this;
  }

  has(selection: SelectionNode) {
    return this.selections.has(selection);
  }

  hasSelections() {
    return this.selections.size > 0;
  }

  getChild(key: string | number) {
    return this.children.get(key);
  }

  clone() {
    return new PartialBoundaries().merge(this);
  }

  set(key: string | number, boundary: PartialBoundaries) {
    const child = this.getChild(key);

    this.children.set(
      key,
      // Create a new PartialBoundaries instance to avoid mutating any cached
      // execResult partialBoundaries objects
      child ? child.clone().merge(boundary) : boundary
    );
  }

  merge(boundaries: PartialBoundaries) {
    boundaries.selections.forEach((selection) => this.add(selection));
    boundaries.children.forEach((child, key) => this.set(key, child));

    return this;
  }
}

function shouldPrune({ dataState }: ExecResult<any>, context: ReadContext) {
  if (dataState === "deferPartial" || dataState === "streamPartial") {
    return true;
  }

  if (dataState === "complete" || dataState === "streaming") {
    return !!(
      // If the last cache write repaired a partial @stream array to a
      // complete array, the stream array might contain stale entries after
      // the last written value. We only want to deliver the results up to
      // the index the network wrote so we need to prune it too.
      (
        context.streamInfo ||
        // The network hasn't delivered these @defer boundaries yet, so prune
        // the (possibly complete) cached data sitting at them.
        context.isDeferPending
      )
    );
  }

  return false;
}

// Describes the data state transitions that change the running state when it's
// combined with the next data state. Omitted object values represent
// "impossible" merges where the data state should remain the same.
const DATA_STATE_MERGES: Record<
  DataState,
  Partial<Record<DataState, DataState>>
> = {
  empty: {
    complete: "partial",
    deferPartial: "partial",
    streaming: "partial",
    streamPartial: "partial",
  },
  deferPartial: {
    empty: "partial",
  },
  streamPartial: {
    deferPartial: "deferPartial",
    empty: "partial",
  },
  streaming: {
    deferPartial: "deferPartial",
    empty: "partial",
    streamPartial: "streamPartial",
  },
  complete: {
    deferPartial: "deferPartial",
    streaming: "streaming",
    streamPartial: "streamPartial",
    empty: "partial",
  },
  partial: {},
};

function mergeDataState(
  current: DataState | undefined,
  next: DataState
): DataState {
  if (next === "partial") {
    return "partial";
  }

  if (!current || current === next) {
    return next;
  }

  return DATA_STATE_MERGES[current][next] || current;
}

function missingFieldObjectDescription(
  objectOrReference: StoreObject | Reference | undefined,
  policies: Policies
) {
  if (isReference(objectOrReference)) {
    return `${objectOrReference.__ref} object`;
  }

  const id =
    objectOrReference ? policies.identify(objectOrReference)[0] : undefined;

  if (id) {
    return `${id} object`;
  }

  try {
    return `object ${JSON.stringify(
      objectOrReference || {},
      (_, value) => (typeof value === "bigint" ? value.toString() : value),
      2
    )}`;
  } catch {
    return objectOrReference?.__typename ?
        `object of type ${objectOrReference.__typename}`
      : "object";
  }
}

function isFragmentRoot(fragmentSpread: FragmentSpreadNode) {
  return (
    fragmentSpread.directives?.some(
      (directive) =>
        directive.name.value === "_apollo" &&
        directive.arguments?.some(
          (arg) =>
            arg.name.value === "fragmentRoot" &&
            arg.value.kind === Kind.BOOLEAN &&
            arg.value.value
        )
    ) ?? false
  );
}

function isMaskedSpread(fragmentSpread: FragmentSpreadNode) {
  return (
    fragmentSpread.directives?.some(
      (directive) =>
        directive.name.value === "_apollo" &&
        directive.arguments?.some(
          (arg) =>
            arg.name.value === "mask" &&
            arg.value.kind === Kind.BOOLEAN &&
            arg.value.value
        )
    ) ?? false
  );
}
