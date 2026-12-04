import { enableExperimentalFragmentVariables, gql } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { spyOnConsole } from "@apollo/client/testing/internal";

enableExperimentalFragmentVariables();

test("uses variables in a root fragment that declares variables", () => {
  const fragment = gql`
    fragment UserCard($size: Int) on User {
      id
      avatar(size: $size)
    }
  `;

  using _ = spyOnConsole("warn");

  const cache = new InMemoryCache();

  cache.writeFragment({
    fragment,
    id: "User:1",
    variables: { size: 96 },
    data: { __typename: "User", id: "1", avatar: "large.png" },
  });

  const update = jest.fn((data: any) => ({
    ...data,
    avatar: "large-updated.png",
  }));

  const result = cache.updateFragment(
    { fragment, id: "User:1", variables: { size: 96 } },
    update
  );

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({
    __typename: "User",
    id: "1",
    avatar: "large.png",
  });
  expect(result).toStrictEqualTyped({
    __typename: "User",
    id: "1",
    avatar: "large-updated.png",
  });

  expect(cache.extract()).toStrictEqualTyped({
    __META: { extraRootIds: ["User:1"] },
    "User:1": {
      __typename: "User",
      id: "1",
      'avatar({"size":96})': "large-updated.png",
    },
  });

  expect(console.warn).not.toHaveBeenCalled();
});
