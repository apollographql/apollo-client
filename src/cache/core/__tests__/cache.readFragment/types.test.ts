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
    cache.readFragment({
      fragment: typedNode,
      id: "ROOT_QUERY",
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", variables: {} });
    cache.readFragment({ fragment, id: "User:1", variables: { foo: "bar" } });
    cache.readFragment({ fragment, id: "User:1", variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", variables: {} });
    cache.readFragment({ fragment, id: "User:1", variables: { foo: "bar" } });
    cache.readFragment({ fragment, id: "User:1", variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", variables: {} });
    cache.readFragment({ fragment, id: "User:1", variables: { foo: "bar" } });
    cache.readFragment({ fragment, id: "User:1", variables: { bar: "baz" } });
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", variables: {} });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error
      variables: {},
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to cache.readFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", variables: {} });
    cache.readFragment({ fragment, id: "User:1", variables: { limit: 10 } });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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
    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty variables
      variables: {},
    });
    cache.readFragment({ fragment, id: "User:1", variables: { id: "1" } });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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
    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty variables
      variables: {},
    });
    cache.readFragment({ fragment, id: "User:1", variables: { id: "1" } });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: { id: "1", language: "en" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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
    cache.readFragment({
      fragment,
      id: "ROOT_QUERY",
      fragmentVariables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("does not allow fragmentVariables with an untyped DocumentNode", () => {
    const fragment = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { bar: "baz" },
    });

    const options = {
      fragment,
      id: "User:1",
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.readFragment(options);
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.readFragment(options, true);
  });

  test("does not allow fragmentVariables with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    cache.readFragment({ fragment, id: "User:1", variables: { id: "1" } });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: {},
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });

    const options = {
      fragment,
      id: "User:1",
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.readFragment(options);
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    cache.readFragment(options, true);
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { foo: "bar" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { bar: "baz" },
    });
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 1 },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {},
      fragmentVariables: { size: 1 },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TFragmentVariables as `never`", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }, never> =
      gql``;

    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error
      fragmentVariables: {},
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to cache.readFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    cache.readFragment({ fragment, id: "User:1" });
    cache.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { limit: 10 },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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

    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { id: "1" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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

    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { id: "1" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { id: "1", language: "en" },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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

    cache.readFragment({
      fragment,
      id: "User:1",
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    cache.readFragment({
      fragment,
      id: "User:1",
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
      cache.readFragment({
        fragment,
        id: "User:1",
        variables: { locale: "en" },
        fragmentVariables: { size: 32 },
      })
    ).toEqualTypeOf<{ avatar: string } | null>();
  });

  test("allows explicit TData and TVariables generic arguments", () => {
    const fragment = gql``;

    cache.readFragment<{ greeting: string }, { id: string }>({
      fragment,
      id: "User:1",
      variables: { id: "1" },
    });
    cache.readFragment<{ greeting: string }, { id: string }>({
      fragment,
      id: "User:1",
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
    cache.readFragment<{ greeting: string }, { size: number }, { id: string }>({
      fragment,
      id: "User:1",
      variables: { id: "1" },
      fragmentVariables: { size: 32 },
    });
  });

  test("does not allow explicit generic arguments with a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { avatar: string },
      { size: number }
    > = gql``;

    cache.readFragment<{ avatar: string }>({
      // @ts-expect-error TypedFragmentDocumentNode requires type inference
      fragment,
      id: "User:1",
      // @ts-expect-error fragmentVariables requires type inference
      fragmentVariables: { size: 32 },
    });
  });
});
