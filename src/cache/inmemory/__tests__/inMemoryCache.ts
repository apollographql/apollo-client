import { gql } from "graphql-tag";

import { InMemoryCache } from "@apollo/client/cache";

describe("InMemoryCache", () => {
  it("shares the addTypename transform across cache instances", () => {
    const query = gql`
      query {
        user {
          id
        }
      }
    `;

    const cache1 = new InMemoryCache();

    const transformedDocument = cache1.transformDocument(query);

    expect(transformedDocument).not.toBe(query);

    const cache2 = new InMemoryCache();

    expect(cache2.transformDocument(query)).toBe(transformedDocument);

    cache2.gc({ resetResultCache: true });

    expect(cache1.transformDocument(query)).toBe(transformedDocument);
  });
});
