import { gql } from "graphql-tag";

import { ApolloClient } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { ApolloLink } from "@apollo/client/link";

describe("QueryManager", () => {
  it("shares the document info cache across client instances", () => {
    const query = gql`
      query {
        hello
      }
    `;

    const client1 = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });
    const client2 = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    });

    expect(client1["queryManager"].getDocumentInfo(query)).toBe(
      client2["queryManager"].getDocumentInfo(query)
    );

    client1.stop();
    client2.stop();
  });
});
