import { gql } from "graphql-tag";

import { InMemoryCache } from "@apollo/client/cache";

describe("InMemoryCache", () => {
  it("shares the addTypename transform across cache instances", () => {
    const query = gql`
      query {
        hello
      }
    `;

    const cache1 = new InMemoryCache();
    const cache2 = new InMemoryCache();

    expect(cache1.transformDocument(query)).toBe(
      cache2.transformDocument(query)
    );
  });
});
