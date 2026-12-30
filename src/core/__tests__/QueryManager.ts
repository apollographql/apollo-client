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

  it("does not share nested default variables across client instances", () => {
    const query = gql`
      query ($input: UserInput = { id: 1, tags: ["a"] }) {
        user(input: $input) {
          id
        }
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

    const variables1 = client1["queryManager"].getVariables(query);
    variables1.input.id = 2;
    variables1.input.tags.push("b");

    expect(client2["queryManager"].getVariables(query)).toEqual({
      input: { id: 1, tags: ["a"] },
    });

    client1.stop();
    client2.stop();
  });
});
