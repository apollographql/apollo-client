import { equal } from "@wry/equality";
import type {
  DirectiveNode,
  DocumentNode,
  FieldNode,
  FragmentDefinitionNode,
  FragmentSpreadNode,
  InlineFragmentNode,
  SelectionNode,
  SelectionSetNode,
} from "graphql";
import { Kind } from "graphql";

import type { ObservableQuery, OperationVariables } from "@apollo/client";

import { createFragmentMap } from "./createFragmentMap.js";
import { getFragmentDefinitions } from "./getFragmentDefinitions.js";
import { getFragmentFromSelection } from "./getFragmentFromSelection.js";
import { getFragmentScope } from "./getFragmentScope.js";
import { getMainDefinition } from "./getMainDefinition.js";
import { isField } from "./isField.js";
import { isFragmentRoot } from "./isFragmentRoot.js";
import { resultKeyNameFromField } from "./resultKeyNameFromField.js";
import { shouldInclude } from "./shouldInclude.js";
import type { FragmentMap } from "./types/FragmentMap.js";

// Returns true if aResult and bResult are deeply equal according to the fields
// selected by the given query, ignoring any fields marked as @nonreactive.
export function equalByQuery(
  query: DocumentNode,
  { data: aData, ...aRest }: Partial<ObservableQuery.Result<unknown>>,
  { data: bData, ...bRest }: Partial<ObservableQuery.Result<unknown>>,
  variables?: OperationVariables,
  rootFragmentVariables?: OperationVariables
): boolean {
  const definition = getMainDefinition(query);

  // We might be comparing a fragment document which creates a query with a root
  // selection as the fragment annotated with `@_apollo(fragmentRoot: true)`. In
  // that case, the variables for the fragment are bound to the rootFragmentVariables
  // argument so we want to make sure the variablesScope is set correctly.
  if (
    definition.variableDefinitions &&
    definition.selectionSet.selections.some(isFragmentRoot)
  ) {
    rootFragmentVariables ??= {};
  }

  return (
    equal(aRest, bRest) &&
    equalBySelectionSet(definition.selectionSet, aData, bData, {
      fragmentMap: createFragmentMap(getFragmentDefinitions(query)),
      variables,
      variablesScope: rootFragmentVariables ?? variables,
    })
  );
}

// Encapsulates the information used by equalBySelectionSet that does not change
// during the recursion.
interface CompareContext<TVariables extends OperationVariables> {
  fragmentMap: FragmentMap;
  variables: TVariables | undefined;
  variablesScope: TVariables | undefined;
}

function equalBySelectionSet(
  selectionSet: SelectionSetNode,
  aResult: any,
  bResult: any,
  context: CompareContext<OperationVariables>
): boolean {
  if (aResult === bResult) {
    return true;
  }

  const seenSelections = new Set<SelectionNode>();

  // Returning true from this Array.prototype.every callback function skips the
  // current field/subtree. Returning false aborts the entire traversal
  // immediately, causing equalBySelectionSet to return false.
  return selectionSet.selections.every((selection) => {
    // Avoid re-processing the same selection at the same level of recursion, in
    // case the same field gets included via multiple indirect fragment spreads.
    if (seenSelections.has(selection)) return true;
    seenSelections.add(selection);

    // Ignore @skip(if: true) and @include(if: false) fields.
    if (!shouldInclude(selection, context.variablesScope)) return true;

    // If the field or (named) fragment spread has a @nonreactive directive on
    // it, we don't care if it's different, so we pretend it's the same.
    if (selectionHasNonreactiveDirective(selection)) return true;

    if (isField(selection)) {
      const resultKey = resultKeyNameFromField(selection);
      const aResultChild = aResult && aResult[resultKey];
      const bResultChild = bResult && bResult[resultKey];
      const childSelectionSet = selection.selectionSet;

      if (!childSelectionSet) {
        // These are scalar values, so we can compare them with deep equal
        // without redoing the main recursive work.
        return equal(aResultChild, bResultChild);
      }

      const aChildIsArray = Array.isArray(aResultChild);
      const bChildIsArray = Array.isArray(bResultChild);
      if (aChildIsArray !== bChildIsArray) return false;
      if (aChildIsArray && bChildIsArray) {
        const length = aResultChild.length;
        if (bResultChild.length !== length) {
          return false;
        }
        for (let i = 0; i < length; ++i) {
          if (
            !equalBySelectionSet(
              childSelectionSet,
              aResultChild[i],
              bResultChild[i],
              context
            )
          ) {
            return false;
          }
        }
        return true;
      }

      return equalBySelectionSet(
        childSelectionSet,
        aResultChild,
        bResultChild,
        context
      );
    } else {
      const fragment = getFragmentFromSelection(selection, context.fragmentMap);
      if (fragment) {
        // The fragment might === selection if it's an inline fragment, but
        // could be !== if it's a named fragment ...spread.
        if (selectionHasNonreactiveDirective(fragment)) return true;

        let fragmentContext = context;
        if (
          selection.kind === Kind.FRAGMENT_SPREAD &&
          fragment.kind === Kind.FRAGMENT_DEFINITION
        ) {
          const variablesScope = getFragmentScope(selection, {
            fragment,
            variables: context.variables,
            parentScope: context.variablesScope,
          });
          fragmentContext = { ...fragmentContext, variablesScope };
        }

        return equalBySelectionSet(
          fragment.selectionSet,
          // Notice that we reuse the same aResult and bResult values here,
          // since the fragment ...spread does not specify a field name, but
          // consists of multiple fields (within the fragment's selection set)
          // that should be applied to the current result value(s).
          aResult,
          bResult,
          fragmentContext
        );
      }
    }
  });
}

function selectionHasNonreactiveDirective(
  selection:
    | FieldNode
    | InlineFragmentNode
    | FragmentSpreadNode
    | FragmentDefinitionNode
): boolean {
  return (
    !!selection.directives && selection.directives.some(directiveIsNonreactive)
  );
}

function directiveIsNonreactive(dir: DirectiveNode): boolean {
  return dir.name.value === "nonreactive";
}
