import type {
  FragmentType,
  OperationVariables,
  Reference,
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
    client.writeFragment({
      fragment: typedNode,
      id: "ROOT_QUERY",
      data: { foo: "foo" },
      variables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("variables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    client.writeFragment({ fragment, id: "User:1", data: {} });
    client.writeFragment({ fragment, id: "User:1", data: {}, variables: {} });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      variables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      variables: { bar: "baz" },
    });
  });

  test("variables are optional and can be anything with unspecified TVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }> = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { bar: "baz" },
    });
  });

  test("variables are optional and can be anything with OperationVariables on a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      OperationVariables
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: { bar: "baz" },
    });
  });

  test("variables are optional when TVariables are empty", () => {
    const fragment: TypedDocumentNode<
      { greeting: string },
      Record<string, never>
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
  });

  test("is invalid with TVariables as `never`", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, never> = gql``;

    // @ts-expect-error
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      // @ts-expect-error
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "greeting" },
      // @ts-expect-error no variables argument allowed
      variables: {
        foo: "bar",
      },
    });
  });

  test("optional variables are optional to client.writeFragment", () => {
    const fragment: TypedDocumentNode<{ posts: string[] }, { limit?: number }> =
      gql``;

    client.writeFragment({ fragment, id: "User:1", data: { posts: [] } });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: { limit: 10 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      // @ts-expect-error empty variables
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      // @ts-expect-error empty variables
      variables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      // @ts-expect-error missing required variable
      variables: { language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: { id: "1", language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
      variables: {
        id: "1",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "character" },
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
    client.writeFragment({
      fragment,
      id: "ROOT_QUERY",
      data: { foo: "value" },
      fragmentVariables: {
        bar: 4,
        // @ts-expect-error
        nonExistingVariable: "string",
      },
    });
  });

  test("fragmentVariables are optional and can be anything with an untyped DocumentNode", () => {
    const fragment = gql``;

    client.writeFragment({ fragment, id: "User:1", data: {} });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      fragmentVariables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: {},
      fragmentVariables: { bar: "baz" },
    });
  });

  test("fragmentVariables are optional and can be anything with a TypedDocumentNode", () => {
    const fragment: TypedDocumentNode<{ greeting: string }, { id: string }> =
      gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: { id: "1" },
      fragmentVariables: { foo: "bar" },
    });
  });

  test("fragmentVariables are optional and can be anything with unspecified TFragmentVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<{ greeting: string }> = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: { foo: "bar" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: { bar: "baz" },
    });
  });

  test("variables are optional and do not allow unknown variables with unspecified TOperationVariables on a TypedFragmentDocumentNode", () => {
    const fragment: TypedFragmentDocumentNode<
      { greeting: string },
      { size: number }
    > = gql``;

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: { size: 1 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      variables: {},
      fragmentVariables: { size: 1 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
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

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      // @ts-expect-error
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { greeting: "value" },
      // @ts-expect-error no fragmentVariables argument allowed
      fragmentVariables: {
        foo: "bar",
      },
    });
  });

  test("optional fragment variables are optional to client.writeFragment", () => {
    const fragment: TypedFragmentDocumentNode<
      { posts: string[] },
      { limit?: number }
    > = gql``;

    client.writeFragment({ fragment, id: "User:1", data: { posts: [] } });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      fragmentVariables: { limit: 10 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { posts: [] },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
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
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      // @ts-expect-error empty fragmentVariables
      fragmentVariables: {},
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: { id: "1" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      // @ts-expect-error missing required fragment variable
      fragmentVariables: { language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: { id: "1", language: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: {
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
      fragmentVariables: {
        id: "1",
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { character: "value" },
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

    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing variables argument
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      fragmentVariables: { size: 32 },
    });
    // @ts-expect-error missing fragmentVariables argument
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: {
        locale: "en",
        // @ts-expect-error fragment variable passed to variables
        size: 32,
      },
      fragmentVariables: { size: 32 },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { avatar: "value" },
      variables: { locale: "en" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error operation variable passed to fragmentVariables
        locale: "en",
      },
    });
  });

  type UserFragment = {
    __typename: "User";
    id: string;
    avatar: string;
  } & { " $fragmentName"?: "UserFragment" };

  test("variables and fragmentVariables are optional when from is a FragmentType", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;
    const from = {} as FragmentType<UserFragment>;

    client.writeFragment({
      fragment,
      from,
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      variables: { locale: "en" },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      fragmentVariables: {
        // @ts-expect-error wrong type for fragment variable
        size: "32",
      },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
  });

  test("variables and fragmentVariables are optional when from is an object", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { locale: "en" },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: {
        size: 32,
        // @ts-expect-error unknown fragment variable
        foo: "bar",
      },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: {
        locale: "en",
        // @ts-expect-error unknown variable
        foo: "bar",
      },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      fragmentVariables: {
        // @ts-expect-error wrong type for fragment variable
        size: "32",
      },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
  });

  test("requires variables and fragmentVariables when from is a string", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    // @ts-expect-error missing variables and fragmentVariables
    client.writeFragment({
      fragment,
      from: "User:1",
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    // @ts-expect-error missing variables
    client.writeFragment({
      fragment,
      from: "User:1",
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    // @ts-expect-error missing fragmentVariables
    client.writeFragment({
      fragment,
      from: "User:1",
      variables: { locale: "en" },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from: "User:1",
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
  });

  test("requires variables and fragmentVariables when from is a Reference", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;
    const from = {} as Reference;

    // @ts-expect-error missing variables and fragmentVariables
    client.writeFragment({
      fragment,
      from,
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    // @ts-expect-error missing variables
    client.writeFragment({
      fragment,
      from,
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    // @ts-expect-error missing fragmentVariables
    client.writeFragment({
      fragment,
      from,
      variables: { locale: "en" },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      from,
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
  });

  test("requires variables and fragmentVariables when id is used", () => {
    const fragment: TypedFragmentDocumentNode<
      UserFragment,
      { size: number },
      { locale: string }
    > = gql``;

    // @ts-expect-error missing variables and fragmentVariables
    client.writeFragment({
      fragment,
      id: "User:1",
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    // @ts-expect-error missing variables
    client.writeFragment({
      fragment,
      id: "User:1",
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    // @ts-expect-error missing fragmentVariables
    client.writeFragment({
      fragment,
      id: "User:1",
      variables: { locale: "en" },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
    client.writeFragment({
      fragment,
      id: "User:1",
      variables: { locale: "en" },
      fragmentVariables: { size: 32 },
      data: { __typename: "User", id: "1", avatar: "avatar.png" },
    });
  });
});
