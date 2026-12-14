/**
 * @internal
 * Used to set `extensions` on the GraphQL result without exposing it
 * unnecessarily. Only use internally!
 */
export const extensionsSymbol = Symbol.for("apollo.result.extensions");

/**
 * For use in Cache implementations only.
 * This should not be used in userland code.
 */
export const streamInfoSymbol = Symbol.for("apollo.result.streamInfo");

/**
 * @internal
 * Used to store information about each fragment spread on a result
 * object, such as its variables, so it can be read when the object is passed
 * to `from` in fragment APIs. Only use internally!
 */
export const fragmentInfoSymbol = Symbol.for("apollo.fragments.info");

/**
 * @internal
 * Used to pass root fragment arguments to cache.read and cache.write when the
 * cache supports fragment variables. Only use internally!
 */
export const rootFragmentVariablesSymbol = Symbol.for(
  "apollo.fragments.rootVariables"
);

/**
 * @internal
 * Used as key for `ApolloClient.WatchQueryOptions`.
 *
 * Meant for framework integrators only!
 */
export const variablesUnknownSymbol = Symbol.for(
  "apollo.observableQuery.variablesUnknown"
);

/**
 * @internal
 * Used to tell `ApolloCache.diff` whether to handle incremental results. This
 * changes the behavior of `returnPartialData: false` when handling incremental
 * queries with partial or empty data at a `@defer` or `@stream` boundary. This
 * also signals to the cache that it should return a data state.
 *
 * When `handleIncrementalSymbol` is not provided, the cache should behave as it
 * does today.
 *
 * 3rd party caches that want to implement this behavior should talk to the
 * Apollo Client team. Open a GitHub issue so we can chat with you on what is
 * required for this to work in Apollo Client version 4.x.
 *
 * Meant for cache implementers only. This should not be used in userland code.
 */
export const handleIncrementalSymbol = Symbol.for(
  "apollo.cache.handleIncremental"
);

/**
 * @internal
 * Used to store a comparable version of the missing tree on a
 * `MissingFieldError` so that missing fields can be compared without
 * formatting the missing field messages. Only use internally!
 */
export const missingTreeSymbol = Symbol.for("apollo.cache.missingTree");

/**
 * @internal
 * Used to determine whether a cache provides fragment variables on the returned
 * result objects so that fragment variables can be passed using the `from`
 * option on `watchFragment`.
 *
 * 3rd party caches that want to implement this behavior should talk to the
 * Apollo Client team. Open a GitHub issue so we can chat with you on what is
 * required for this to work in Apollo Client version 4.x.
 *
 * Meant for cache implementors only. This should not be used in userland code.
 */
export const supportsFragmentVariablesSymbol = Symbol.for(
  "apollo.cache.supportsFragmentVariables"
);
