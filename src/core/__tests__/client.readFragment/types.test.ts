import { expectTypeOf } from "expect-type";

import type {
  OperationVariables,
  TypedDocumentNode,
  TypedFragmentDocumentNode,
} from "@apollo/client";
import { ApolloClient, ApolloLink, gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    client.readFragment({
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

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", variables: {} });
    client.readFragment({ fragment, id: "User:1", variables: { foo: "bar" } });
    client.readFragment({ fragment, id: "User:1", variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", variables: {} });
    client.readFragment({ fragment, id: "User:1", variables: { foo: "bar" } });
    client.readFragment({ fragment, id: "User:1", variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", variables: {} });
    client.readFragment({ fragment, id: "User:1", variables: { foo: "bar" } });
    client.readFragment({ fragment, id: "User:1", variables: { bar: "baz" } });
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", variables: {} });
    client.readFragment({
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

    // @ts-expect-error
    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error
      variables: {},
    });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to client.readFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", variables: {} });
    client.readFragment({ fragment, id: "User:1", variables: { limit: 10 } });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.readFragment({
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
    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty variables
      variables: {},
    });
    client.readFragment({ fragment, id: "User:1", variables: { id: "1" } });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.readFragment({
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
    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty variables
      variables: {},
    });
    client.readFragment({ fragment, id: "User:1", variables: { id: "1" } });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: { id: "1", language: "en" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.readFragment({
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
    client.readFragment({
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

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: {},
    });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: { foo: "bar" },
    });

    const options = {
      fragment,
      id: "User:1",
      fragmentVariables: { foo: "bar" },
    };
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    client.readFragment(options);
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    client.readFragment(options, true);
  });

  test("does not allow fragmentVariables with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    client.readFragment({ fragment, id: "User:1", variables: { id: "1" } });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: { id: "1" },
      // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
      fragmentVariables: {},
    });
    client.readFragment({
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
    client.readFragment(options);
    // @ts-expect-error fragmentVariables requires a TypedFragmentDocumentNode
    client.readFragment(options, true);
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { foo: "bar" },
    });
    client.readFragment({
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

    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 1 },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: {},
      fragmentVariables: { size: 1 },
    });
    client.readFragment({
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

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    client.readFragment({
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

    // @ts-expect-error
    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error
      fragmentVariables: {},
    });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to client.readFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({ fragment, id: "User:1", fragmentVariables: {} });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { limit: 10 },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.readFragment({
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

    // @ts-expect-error missing fragmentVariables argument
    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { id: "1" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.readFragment({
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

    // @ts-expect-error missing fragmentVariables argument
    client.readFragment({ fragment, id: "User:1" });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { id: "1" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { id: "1", language: "en" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.readFragment({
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

    client.readFragment({
      fragment,
      id: "User:1",
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing variables argument
    client.readFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables argument
    client.readFragment({
      fragment,
      id: "User:1",
      variables: { locale: "en" },
    });
    client.readFragment({
      fragment,
      id: "User:1",
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    client.readFragment({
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

    const result = client.readFragment({
      fragment,
      id: "User:1",
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });

    expectTypeOf(result).toEqualTypeOf<{ avatar: string } | null>();
  });

  test("infers TData from a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    const result = client.readFragment({
      fragment,
      id: "User:1",
      variables: { id: "1" },
    });

    expectTypeOf(result).toEqualTypeOf<{ greeting: string } | null>();
  });

  test("allows explicit TData and TVariables generic arguments", () => {
    const fragment = gql``;

    expectTypeOf(
      client.readFragment<{ greeting: string }>({ fragment, id: "User:1" })
    ).toEqualTypeOf<{ greeting: string } | null>();
    expectTypeOf(
      client.readFragment<{ greeting: string }, { id: string }>({
        fragment,
        id: "User:1",
        variables: { id: "1" },
      })
    ).toEqualTypeOf<{ greeting: string } | null>();
    client.readFragment<{ greeting: string }, { id: string }>(
      // @ts-expect-error missing variables
      { fragment, id: "User:1" }
    );
    client.readFragment<{ greeting: string }, { id: string }>({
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
    client.readFragment<{ greeting: string }, { size: number }, { id: string }>(
      {
        fragment,
        id: "User:1",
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

    client.readFragment<{ avatar: string }>({
      // @ts-expect-error TypedFragmentDocumentNode requires type inference
      fragment,
      id: "User:1",
      // @ts-expect-error fragmentVariables requires type inference
      fragmentVariables: { size: 32 },
    });
  });
});
