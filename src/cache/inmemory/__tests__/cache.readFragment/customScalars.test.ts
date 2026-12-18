import { gql } from "@apollo/client";
import { InMemoryCache } from "@apollo/client/cache";
import { bigIntScalar, dateScalar } from "@apollo/client/testing/internal";

test("returns parsed custom scalar fields", () => {
  const fragment = gql`
    fragment EventFields on Event {
      id
      startDate
    }
  `;
  const cache = new InMemoryCache({
    scalars: { Date: dateScalar },
    typePolicies: {
      Event: {
        fields: {
          startDate: { scalar: "Date" },
        },
      },
    },
  });

  cache.writeFragment({
    fragment,
    data: {
      __typename: "Event",
      id: "1",
      startDate: "2026-01-01",
    },
  });

  expect(
    cache.readFragment({
      fragment,
      id: "Event:1",
    })
  ).toStrictEqualTyped({
    __typename: "Event",
    id: "1",
    startDate: new Date(2026, 0, 1),
  });
});

test("returns null when a field is missing on an object with non-JSON-serializable scalar values", () => {
  const cache = new InMemoryCache({
    scalars: { BigInt: bigIntScalar },
    typePolicies: {
      Product: {
        fields: {
          sku: { scalar: "BigInt" },
        },
      },
    },
  });

  cache.writeFragment({
    fragment: gql`
      fragment OrderFields on Order {
        id
        product {
          sku
        }
      }
    `,
    data: {
      __typename: "Order",
      id: "1",
      product: { __typename: "Product", sku: "5" },
    },
  });

  expect(
    cache.readFragment({
      fragment: gql`
        fragment OrderFields on Order {
          id
          product {
            sku
            name
          }
        }
      `,
      id: "Order:1",
    })
  ).toBeNull();
});
