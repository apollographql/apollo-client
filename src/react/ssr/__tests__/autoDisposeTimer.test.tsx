/** @jest-environment node */
import { gql } from "graphql-tag";
import React from "react";
import { prerenderToNodeStream } from "react-dom/static";

import type { TypedDocumentNode } from "@apollo/client";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import {
  ApolloProvider,
  useSuspenseFragment,
  useSuspenseQuery,
} from "@apollo/client/react";
import { prerenderStatic } from "@apollo/client/react/ssr";
import { wait } from "@apollo/client/testing/internal";
import { Observable } from "@apollo/client/utilities";

test("`useSuspenseQuery` does not keep the process alive after `prerenderStatic` completes", async () => {
  const query: TypedDocumentNode<{ greeting: string }> = gql`
    query {
      greeting
    }
  `;

  function Greeting() {
    const { data } = useSuspenseQuery(query);

    return <main>{data.greeting}</main>;
  }

  const client = new ApolloClient({
    ssrMode: true,
    cache: new InMemoryCache(),
    link: new ApolloLink(
      () =>
        new Observable((observer) => {
          observer.next({ data: { greeting: "Hello" } });
          observer.complete();
        })
    ),
  });

  const activeTimeouts = process
    .getActiveResourcesInfo()
    .filter((resource) => resource === "Timeout").length;

  const { result } = await prerenderStatic({
    tree: (
      <ApolloProvider client={client}>
        <React.Suspense fallback={<p>Loading</p>}>
          <Greeting />
        </React.Suspense>
      </ApolloProvider>
    ),
    context: { client },
    renderFunction: prerenderToNodeStream,
  });

  expect(result).toBe("<!--$--><main>Hello</main><!--/$-->");

  // Let short-lived timers scheduled during the render run first (e.g. the
  // 0ms `updatePolling` timer in `ObservableQuery` and the 100ms cleanup timer
  // in `WeakCache`). These don't delay process shutdown in a meaningful way.
  await wait(200);
  expect(
    process
      .getActiveResourcesInfo()
      .filter((resource) => resource === "Timeout").length
  ).toBe(activeTimeouts);
});

test("`useSuspenseFragment` does not keep the process alive after `prerenderStatic` completes", async () => {
  const fragment: TypedDocumentNode<{
    __typename: "User";
    id: number;
    name: string;
  }> = gql`
    fragment UserFields on User {
      id
      name
    }
  `;

  function User() {
    const { data } = useSuspenseFragment({
      fragment,
      from: { __typename: "User", id: 1 },
    });

    return <main>{data.name}</main>;
  }

  const client = new ApolloClient({
    ssrMode: true,
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  client.writeFragment({
    fragment,
    data: { __typename: "User", id: 1, name: "Apollo" },
  });

  const activeTimeouts = process
    .getActiveResourcesInfo()
    .filter((resource) => resource === "Timeout").length;

  const { result } = await prerenderStatic({
    tree: (
      <ApolloProvider client={client}>
        <React.Suspense fallback={<p>Loading</p>}>
          <User />
        </React.Suspense>
      </ApolloProvider>
    ),
    context: { client },
    renderFunction: prerenderToNodeStream,
  });

  expect(result).toBe("<!--$--><main>Apollo</main><!--/$-->");

  // Let short-lived timers scheduled during the render run first (e.g. the
  // 0ms `updatePolling` timer in `ObservableQuery` and the 100ms cleanup timer
  // in `WeakCache`). These don't delay process shutdown in a meaningful way.
  await wait(200);
  expect(
    process
      .getActiveResourcesInfo()
      .filter((resource) => resource === "Timeout").length
  ).toBe(activeTimeouts);
});
