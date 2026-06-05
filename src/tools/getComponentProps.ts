import type { KnowledgeFile } from "../types.js";

export function getComponentProps(
  knowledge: KnowledgeFile,
  args: { name: string }
) {
  const component =
    knowledge.components[args.name] ||
    knowledge.components[
      Object.keys(knowledge.components).find(
        (k) => k.toLowerCase() === args.name.toLowerCase()
      ) || ""
    ];

  if (!component) {
    return {
      error: `Component "${args.name}" not found.`,
      availableComponents: Object.keys(knowledge.components).sort(),
    };
  }

  const propsTable = Object.entries(component.props).map(
    ([propName, propDef]) => {
      let usageHint = propDef.description || "";

      // Generate usage hint from type info if no description
      if (!usageHint) {
        if (propDef.values) {
          usageHint = `One of: ${propDef.values.map((v) => `"${v}"`).join(", ")}`;
        } else if (propDef.type === "bool") {
          usageHint = `Boolean flag${propDef.default !== undefined ? ` (defaults to ${propDef.default})` : ""}`;
        } else if (propDef.type === "func") {
          usageHint = "Callback function";
        } else if (propDef.type === "node") {
          usageHint = "React node (JSX content)";
        } else if (propDef.type === "string") {
          usageHint = `String value${propDef.default ? ` (defaults to "${propDef.default}")` : ""}`;
        }
      }

      return {
        name: propName,
        type: propDef.type,
        required: propDef.required,
        ...(propDef.values && { values: propDef.values }),
        ...(propDef.default !== undefined && { default: propDef.default }),
        usageHint,
      };
    }
  );

  return {
    component: component.name,
    importStatement: component.importStatement,
    totalProps: propsTable.length,
    props: propsTable,
  };
}
