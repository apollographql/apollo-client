import { expectTypeOf } from "expect-type";

import type {
  DataValue,
  OperationVariables,
  Reference,
  StoreObject,
  TypedDocumentNode,
  TypedFragmentDocumentNode,
} from "@apollo/client";
import { gql, InMemoryCache } from "@apollo/client";
import type { ApolloCache, MissingTree } from "@apollo/client/cache";

describe.skip("type tests", () => {
  interface Item {
    __typename: "Item";
    id: number;
    text: string;
  }

  const cache = new InMemoryCache();
  let fragment!: TypedDocumentNode<Item, Record<string, never>>;

  test("from: null -> null", () => {
    const observable = cache.watchFragment({ fragment, from: null });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<null>
    >();
    expectTypeOf(result).toEqualTypeOf<{
      data: null;
      dataState: "complete";
      complete: true;
      missing?: never;
    }>();
  });

  test("from: StoreObject -> TData", () => {
    const observable = cache.watchFragment({
      fragment,
      from: { __typename: "Item", id: 1 },
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Item>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: Item;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: DataValue.Partial<Item>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: string -> TData", () => {
    const observable = cache.watchFragment({ fragment, from: "Item:1" });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Item>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: Item;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: DataValue.Partial<Item>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: Reference -> TData", () => {
    const observable = cache.watchFragment({
      fragment,
      from: { __ref: "Item:1" },
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Item>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: Item;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: DataValue.Partial<Item>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: StoreObject | null -> TData | null", () => {
    const observable = cache.watchFragment({
      fragment,
      from: { __typename: "Item", id: 1 } as StoreObject | null,
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Item | null>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: null;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: Item;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: DataValue.Partial<Item>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: string | null -> TData | null", () => {
    const observable = cache.watchFragment({
      fragment,
      from: "Item:1" as string | null,
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Item | null>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: null;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: Item;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: DataValue.Partial<Item>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: Reference | null -> TData | null", () => {
    const observable = cache.watchFragment({
      fragment,
      from: { __ref: "Item:1" } as Reference | null,
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Item | null>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: null;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: Item;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: DataValue.Partial<Item>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: Array<null> -> Array<null>", () => {
    const observable = cache.watchFragment({
      fragment,
      from: [null],
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Array<null>>
    >();
    expectTypeOf(result).toEqualTypeOf<{
      data: Array<null>;
      dataState: "complete";
      complete: true;
      missing?: never;
    }>();
  });

  test("from: Array<FromValue> -> Array<TData>", () => {
    const observable = cache.watchFragment({
      fragment,
      from: [{ __typename: "Item", id: 1 }, "Item:1", { __ref: "Item:1" }],
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Array<Item>>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: Array<Item>;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: Array<DataValue.Partial<Item> | null>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("from: Array<FromValue | null> -> Array<TData | null>", () => {
    const observable = cache.watchFragment({
      fragment,
      from: [{ __typename: "Item", id: 1 }, null],
    });
    const result = observable.getCurrentResult();

    expectTypeOf(observable).toEqualTypeOf<
      ApolloCache.ObservableFragment<Array<Item | null>>
    >();
    expectTypeOf(result).toEqualTypeOf<
      | {
          data: Array<Item | null>;
          dataState: "complete";
          complete: true;
          missing?: never;
        }
      | {
          data: Array<DataValue.Partial<Item> | null>;
          dataState: "partial";
          complete: false;
          missing?: MissingTree;
        }
    >();
  });

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    cache.watchFragment({
      fragment: typedNode,
      from: { __typename: "Query" },
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, variables: {} });
    cache.watchFragment({ fragment, from: null, variables: { foo: "bar" } });
    cache.watchFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, variables: {} });
    cache.watchFragment({ fragment, from: null, variables: { foo: "bar" } });
    cache.watchFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, variables: {} });
    cache.watchFragment({ fragment, from: null, variables: { foo: "bar" } });
    cache.watchFragment({ fragment, from: null, variables: { bar: "baz" } });
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, variables: {} });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error
      variables: {},
    });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to cache.watchFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, variables: {} });
    cache.watchFragment({ fragment, from: null, variables: { limit: 10 } });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("enforces required variables when TVariables includes required variables", () => {
    const fragment: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error empty variables
      variables: {},
    });
    cache.watchFragment({ fragment, from: null, variables: { id: "1" } });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("requires variables with mixed TVariables", () => {
    const fragment: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error empty variables
      variables: {},
    });
    cache.watchFragment({ fragment, from: null, variables: { id: "1" } });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: { id: "1", language: "en" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("NoInfer prevents adding arbitrary additional fragment variables", () => {
    const fragment = {} as TypedFragmentDocumentNode<
      { foo: string },
      { bar: number }
    >;
    cache.watchFragment({
      fragment,
      from: { __typename: "Query" },
      fragmentVariables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("does not allow fragmentVariables with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.watchFragment({ fragment, from: null });
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.watchFragment({ fragment, from: null, fragmentVariables: {} });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { bar: "baz" },
    });

    const options = { fragment, from: null, fragmentVariables: { foo: "bar" } };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.watchFragment(options);
  });

  test("does not allow fragmentVariables with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    cache.watchFragment({ fragment, from: null, variables: { id: "1" } });
    cache.watchFragment({
      fragment,
      from: null,
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: {},
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });

    const options = {
      fragment,
      from: null,
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.watchFragment(options);
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, fragmentVariables: {} });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { foo: "bar" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { bar: "baz" },
    });
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { size: 1 },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {},
      fragmentVariables: { size: 1 },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
      fragmentVariables: { size: 1 },
    });
  });

  test("fragmentVariables are optional when TFragmentVariables are empty", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, fragmentVariables: {} });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TFragmentVariables as `never`", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }, never> =
      gql``;

    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error
      fragmentVariables: {},
    });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to cache.watchFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    cache.watchFragment({ fragment, from: null });
    cache.watchFragment({ fragment, from: null, fragmentVariables: {} });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { limit: 10 },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        limit: 10,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("enforces required fragment variables when TFragmentVariables includes required variables", () => {
    const fragment: TypedFragmentDocumentNode<
      { character: string },
      { id: string }
    > = gql``;

    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("requires fragmentVariables with mixed TFragmentVariables", () => {
    const fragment: TypedFragmentDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: { id: "1", language: "en" },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.watchFragment({
      fragment,
      from: null,
      fragmentVariables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("types variables and fragmentVariables separately", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number },
      { locale: string }
    > = gql``;

    cache.watchFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    cache.watchFragment({
      fragment,
      from: null,
      variables: { locale: "en" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error operation variable passed to fragmentVariables
        locale: "en",
      },
    });
  });

  test("infers TData from a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number },
      { locale: string }
    > = gql``;

    expectTypeOf(
      cache.watchFragment({
        fragment,
        from: "User:1",
        variables: { locale: "en" },
        fragmentVariables: { size: 32 },
      })
    ).toEqualTypeOf<ApolloCache.ObservableFragment<{ avatar: string }>>();
  });

  test("allows explicit TData and TVariables generic arguments", () => {
    const fragment = gql``;

    cache.watchFragment<{ greeting: string }, { id: string }>({
      fragment,
      from: "User:1",
      variables: { id: "1" },
    });
    cache.watchFragment<{ greeting: string }, { id: string }>({
      fragment,
      from: "User:1",
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("does not allow an explicit TFragmentVariables generic argument", () => {
    const fragment = gql``;

    // @ts-expect-error TFragmentVariables cannot be specified
    cache.watchFragment<{ greeting: string }, { size: number }, { id: string }>(
      {
        fragment,
        from: "User:1",
        variables: { id: "1" },
        fragmentVariables: { size: 32 },
      }
    );
  });

  test("does not allow explicit generic arguments with a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number }
    > = gql``;

    cache.watchFragment<{ avatar: string }>({
      // @ts-expect-error TypedFragmentDocumentNode requires type inference
      fragment,
      from: "User:1",
      // @ts-expect-error fragmentVariables requires type inference
      fragmentVariables: { size: 32 },
    });
  });
});
