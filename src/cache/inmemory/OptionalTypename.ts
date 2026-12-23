import type { HKT } from "@apollo/client/utilities";
import type {
  IsAny,
  Prettify,
  Primitive,
} from "@apollo/client/utilities/internal";

/**
 * Type overrides that make `__typename` optional in data that you write by
 * hand, such as `writeQuery` data, an `optimisticResponse` or a mock. Use these
 * together with the `fieldTypes` option of `InMemoryCache`, which infers the
 * missing `__typename`.
 *
 * `__typename` stays required on objects that can be one of several types,
 * because it can't be inferred there.
 *
 * @example
 *
 * ```ts
 * // apollo.d.ts
 * import type { OptionalTypename } from "@apollo/client/cache";
 *
 * declare module "@apollo/client" {
 *   export interface TypeOverrides extends OptionalTypename.TypeOverrides {}
 * }
 * ```
 */
export declare namespace OptionalTypename {
  export interface TypeOverrides {
    Writable: HKTImplementation.Writable;
  }

  namespace HKTImplementation {
    export interface Writable extends HKT {
      arg1: unknown; // TData
      return: OptionalTypename.Writable<this["arg1"]>;
    }
  }

  export type Writable<TData> = Loosen<TData>;
}

// `TTypename` is calculated from the whole union before `T` is distributed, so
// that each member knows whether the other members have a different typename.
type Loosen<T, TTypename = TypenameOf<T>> = true extends IsAny<T> ? T
: T extends Primitive ? T
: T extends readonly unknown[] ? { [K in keyof T]: Loosen<T[K]> }
: true extends IsSingleLiteral<TTypename> ?
  T extends { __typename?: unknown } ?
    LoosenObject<T>
  : LoosenFields<T>
: LoosenFields<T>;

type LoosenObject<T extends { __typename?: unknown }> = Prettify<
  {
    [K in keyof T as K extends "__typename" ? never : K]: Loosen<T[K]>;
  } & { __typename?: T["__typename"] }
>;

type LoosenFields<T> =
  true extends IsAny<T> ? T
  : T extends Primitive | ((...args: any[]) => unknown) ? T
  : // Leave T alone if it is Record<string, any> and not a specific shape
  string extends keyof T ? T
  : T extends object ? { [K in keyof T]: Loosen<T[K]> }
  : T;

// A union member that doesn't select `__typename` counts as `string`, because it
// could be any type.
type TypenameOf<T> =
  T extends Primitive ? never
  : "__typename" extends keyof T ? NonNullable<T["__typename"]>
  : string;

// `false` for unions of typenames and for a plain `string`, because neither
// identifies a single object type.
type IsSingleLiteral<T, TAll = T> = [T] extends [never] ? false
: string extends T ? false
: T extends unknown ?
  [TAll] extends [T] ?
    true
  : false
: never;
