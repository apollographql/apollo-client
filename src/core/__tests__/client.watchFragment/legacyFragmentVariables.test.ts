import {
  ApolloClient,
  ApolloLink,
  enableExperimentalFragmentVariables,
  gql,
} from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import {
  ObservableStream,
  spyOnConsole,
} from "@apollo/client/testing/internal";

enableExperimentalFragmentVariables();

test("warns and ignores fragmentVariables in a root fragment that declares variables", async () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  using _ = spyOnConsole("warn");

  const client = new ApolloClient({
    link: ApolloLink.empty(),
    cache: new InMemoryCache().restore({
      "User:1": {
        __typename: "User",
        id: "1",
        avatar: "default.png",
        'avatar({"size":32})': "small.png",
        'avatar({"size":96})': "large.png",
      },
    }),
  });

  using stream = new ObservableStream(
    client.watchFragment({
      fragment,
      from: { __typename: "User", id: "1" },
      variables: { size: 96 },
      fragmentVariables: { size: 32 },
    })
  );

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large.png" },
    dataState: "complete",
    complete: true,
  });

  client.writeFragment({
    fragment,
    id: "User:1",
    variables: { size: 32 },
    data: { __typename: "User", id: "1", avatar: "small-updated.png" },
  });

  await expect(stream).not.toEmitAnything();

  client.writeFragment({
    fragment,
    id: "User:1",
    variables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
  });

  await expect(stream).toEmitTypedValue({
    data: { __typename: "User", id: "1", avatar: "large-updated.png" },
    dataState: "complete",
    complete: true,
  });

  await expect(stream).not.toEmitAnything();

  expect(console.warn).toHaveBeenCalledTimes(1);
  expect(console.warn).toHaveBeenNthCalledWith(
    1,
    "`fragmentVariables` is ignored for the '%s' fragment because fragment arguments require GraphQL 17. Use `variables` instead.",
    "UserCard"
  );
});
