import { expectTypeOf } from "expect-type";

import type {
  OperationVariables,
  TypedDocumentNode,
  TypedFragmentDocumentNode,
} from "@apollo/client";
import { gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const cache = new InMemoryCache();

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    cache.updateFragment(
      {
        fragment: typedNode,
        id: "ROOT_QUERY",
        variables: {
          bar: 4,
          // @ts-expect-error
          nonExistingVariable: "string",
        },
      },
      (data) => data
    );
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { foo: "bar" } },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { bar: "baz" } },
      (data) => data
    );
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { foo: "bar" } },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { bar: "baz" } },
      (data) => data
    );
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { foo: "bar" } },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { bar: "baz" } },
      (data) => data
    );
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error
        variables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error no variables argument allowed
        variables: {
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("optional variables are optional to cache.updateFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", variables: {} },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { limit: 10 } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          limit: 10,
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("enforces required variables when TVariables includes required variables", () => {
    const fragment: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error empty variables
        variables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { id: "1" } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("requires variables with mixed TVariables", () => {
    const fragment: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error empty variables
        variables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      { fragment, id: "User:1", variables: { id: "1" } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error missing required variable
        variables: { language: "en" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { id: "1", language: "en" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          language: "en",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("NoInfer prevents adding arbitrary additional fragment variables", () => {
    const fragment = {} as TypedFragmentDocumentNode<
      { foo: string },
      { bar: number }
    >;
    cache.updateFragment(
      {
        fragment,
        id: "ROOT_QUERY",
        fragmentVariables: {
          bar: 4,
          // @ts-expect-error
          nonExistingVariable: "string",
        },
      },
      (data) => data
    );
  });

  test("does not allow fragmentVariables with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      { fragment, id: "User:1", fragmentVariables: {} },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
        fragmentVariables: { foo: "bar" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
        fragmentVariables: { bar: "baz" },
      },
      (data) => data
    );

    const options = {
      fragment,
      id: "User:1",
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.updateFragment(options, (data) => data);
  });

  test("does not allow fragmentVariables with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    cache.updateFragment(
      { fragment, id: "User:1", variables: { id: "1" } },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { id: "1" },
        // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
        fragmentVariables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { id: "1" },
        // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
        fragmentVariables: { foo: "bar" },
      },
      (data) => data
    );

    const options = {
      fragment,
      id: "User:1",
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.updateFragment(options, (data) => data);
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", fragmentVariables: {} },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { foo: "bar" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { bar: "baz" },
      },
      (data) => data
    );
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { size: 1 },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {},
        fragmentVariables: { size: 1 },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          // @ts-expect-error unknown variable
          foo: "bar",
        },
        fragmentVariables: { size: 1 },
      },
      (data) => data
    );
  });

  test("fragmentVariables are optional when TFragmentVariables are empty", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", fragmentVariables: {} },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("is invalid with TFragmentVariables as `never`", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }, never> =
      gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error
        fragmentVariables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error no fragmentVariables argument allowed
        fragmentVariables: {
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("optional fragment variables are optional to cache.updateFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    cache.updateFragment({ fragment, id: "User:1" }, (data) => data);
    cache.updateFragment(
      { fragment, id: "User:1", fragmentVariables: {} },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { limit: 10 },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          limit: 10,
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("enforces required fragment variables when TFragmentVariables includes required variables", () => {
    const fragment: TypedFragmentDocumentNode<
      { character: string },
      { id: string }
    > = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error empty fragmentVariables
        fragmentVariables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { id: "1" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          id: "1",
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("requires fragmentVariables with mixed TFragmentVariables", () => {
    const fragment: TypedFragmentDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error empty fragmentVariables
        fragmentVariables: {},
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { id: "1" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        // @ts-expect-error missing required fragment variable
        fragmentVariables: { language: "en" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: { id: "1", language: "en" },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          id: "1",
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        fragmentVariables: {
          id: "1",
          language: "en",
          // @ts-expect-error unknown fragment variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("types variables and fragmentVariables separately", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number },
      { locale: string }
    > = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { locale: "en" },
        fragmentVariables: { size: 32 },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: {
          locale: "en",
          // @ts-expect-error fragment variable passed to variables
          size: 32,
        },
        fragmentVariables: { size: 32 },
      },
      (data) => data
    );
    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { locale: "en" },
        fragmentVariables: {
          size: 32,
          // @ts-expect-error operation variable passed to fragmentVariables
          locale: "en",
        },
      },
      (data) => data
    );
  });

  test("infers TData from a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number },
      { locale: string }
    > = gql``;

    cache.updateFragment(
      {
        fragment,
        id: "User:1",
        variables: { locale: "en" },
        fragmentVariables: { size: 32 },
      },
      (data) => {
        expectTypeOf(data).toEqualTypeOf<{ avatar: string } | null>();
        return data;
      }
    );
  });

  test("allows explicit TData and TVariables generic arguments", () => {
    const fragment = gql``;

    cache.updateFragment<{ greeting: string }, { id: string }>(
      {
        fragment,
        id: "User:1",
        variables: { id: "1" },
      },
      (data) => data
    );
    cache.updateFragment<{ greeting: string }, { id: string }>(
      {
        fragment,
        id: "User:1",
        variables: {
          id: "1",
          // @ts-expect-error unknown variable
          foo: "bar",
        },
      },
      (data) => data
    );
  });

  test("does not allow an explicit TFragmentVariables generic argument", () => {
    const fragment = gql``;

    cache.updateFragment<
      // @ts-expect-error TFragmentVariables cannot be specified
      { greeting: string },
      { size: number },
      { id: string }
    >(
      {
        fragment,
        id: "User:1",
        variables: { id: "1" },
        fragmentVariables: { size: 32 },
      },
      (data) => data
    );
  });

  test("does not allow explicit generic arguments with a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number }
    > = gql``;

    cache.updateFragment<{ avatar: string }>(
      {
        // @ts-expect-error TypedFragmentDocumentNode requires type inference
        fragment,
        id: "User:1",
        // @ts-expect-error fragmentVariables requires type inference
        fragmentVariables: { size: 32 },
      },
      (data) => data
    );
  });
});
