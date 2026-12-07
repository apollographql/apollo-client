import type { SelectionNode } from "graphql";
import { Kind } from "graphql";

export function isFragmentRoot(selection: SelectionNode) {
  return (
    selection.kind === Kind.FRAGMENT_SPREAD &&
    (selection.directives?.some(
      (directive) =>
        directive.name.value === "_apollo" &&
        directive.arguments?.some(
          (arg) =>
            arg.name.value === "fragmentRoot" &&
            arg.value.kind === Kind.BOOLEAN &&
            arg.value.value
        )
    ) ??
      false)
  );
}
