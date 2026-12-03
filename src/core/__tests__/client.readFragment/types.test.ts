import type { OperationVariables, TypedDocumentNode } from "@apollo/client";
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
});
