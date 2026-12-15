import type { OperationVariables, TypedDocumentNode } from "@apollo/client";
import { gql, InMemoryCache } from "@apollo/client";

describe.skip("type tests", () => {
  const cache = new InMemoryCache();

  test("NoInfer prevents adding arbitrary additional variables", () => {
    const typedNode = {} as TypedDocumentNode<{ foo: string }, { bar: number }>;
    cache.readQuery({
      query: typedNode,
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const query = gql``;

    cache.readQuery({ query });
    cache.readQuery({ query, variables: {} });
    cache.readQuery({ query, variables: { foo: "bar" } });
    cache.readQuery({ query, variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }> = gql``;

    cache.readQuery({ query });
    cache.readQuery({ query, variables: {} });
    cache.readQuery({ query, variables: { foo: "bar" } });
    cache.readQuery({ query, variables: { bar: "baz" } });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const query: TypedDocumentNode<{ greeting: string }, OperationVariables> =
      gql``;

    cache.readQuery({ query });
    cache.readQuery({ query, variables: {} });
    cache.readQuery({ query, variables: { foo: "bar" } });
    cache.readQuery({ query, variables: { bar: "baz" } });
  });

  test("variables are optional when TVariables are empty", () => {
    const query: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    cache.readQuery({ query });
    cache.readQuery({ query, variables: {} });
    cache.readQuery({
      query,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TVariables as `never`", () => {
    const query: TypedDocumentNode<{ greeting: string }, never> = gql``;

    cache.readQuery({
      query,
      // @ts-expect-error
      variables: {},
    });
    cache.readQuery({
      query,
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to cache.readQuery", () => {
    const query: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    cache.readQuery({ query });
    cache.readQuery({ query, variables: {} });
    cache.readQuery({ query, variables: { limit: 10 } });
    cache.readQuery({
      query,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readQuery({
      query,
      variables: {
        limit: 10,
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("enforces required variables when TVariables includes required variables", () => {
    const query: TypedDocumentNode<{ character: string }, { id: string }> =
      gql``;

    // @ts-expect-error missing variables argument
    cache.readQuery({ query });
    cache.readQuery({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    cache.readQuery({ query, variables: { id: "1" } });
    cache.readQuery({
      query,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readQuery({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("requires variables with mixed TVariables", () => {
    const query: TypedDocumentNode<
      { character: string },
      { id: string; language?: string }
    > = gql``;

    // @ts-expect-error missing variables argument
    cache.readQuery({ query });
    cache.readQuery({
      query,
      // @ts-expect-error empty variables
      variables: {},
    });
    cache.readQuery({ query, variables: { id: "1" } });
    cache.readQuery({
      query,
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    cache.readQuery({
      query,
      variables: { id: "1", language: "en" },
    });
    cache.readQuery({
      query,
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readQuery({
      query,
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    cache.readQuery({
      query,
      variables: {
        id: "1",
        language: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });
});
