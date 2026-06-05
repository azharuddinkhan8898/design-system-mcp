import type { KnowledgeFile } from "../types.js";

export function getComponentUsageSnippet(
  knowledge: KnowledgeFile,
  args: { name: string; variant?: string }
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

  // If variant specified, find matching example
  if (args.variant) {
    const example = component.examples.find(
      (ex) => ex.name.toLowerCase() === args.variant!.toLowerCase()
    );

    if (example) {
      return {
        component: component.name,
        variant: example.name,
        importStatement: component.importStatement,
        code: example.code,
        props: example.props,
      };
    }

    // Variant not found — list available ones
    return {
      error: `Variant "${args.variant}" not found for ${component.name}.`,
      availableVariants: component.examples.map((ex) => ex.name),
      defaultSnippet: generateDefaultSnippet(component.name, component.props),
      importStatement: component.importStatement,
    };
  }

  // No variant: generate from first example or defaults
  if (component.examples.length > 0) {
    const example = component.examples[0];
    return {
      component: component.name,
      variant: example.name,
      importStatement: component.importStatement,
      code: example.code,
      props: example.props,
      availableVariants: component.examples.map((ex) => ex.name),
    };
  }

  // No examples — build from required props + defaults
  return {
    component: component.name,
    importStatement: component.importStatement,
    code: generateDefaultSnippet(component.name, component.props),
    availableVariants: [],
  };
}

function generateDefaultSnippet(
  componentName: string,
  props: Record<string, { type: string; required: boolean; values?: unknown[]; default?: unknown }>
): string {
  const requiredProps = Object.entries(props).filter(
    ([name, def]) => def.required && name !== "children"
  );

  const hasChildren = props["children"]?.required;

  const propsStr = requiredProps
    .map(([name, def]) => {
      const value = def.default ?? (def.values ? def.values[0] : getPlaceholder(def.type));
      if (typeof value === "boolean") return value ? `  ${name}` : `  ${name}={false}`;
      if (typeof value === "number") return `  ${name}={${value}}`;
      return `  ${name}="${value}"`;
    })
    .join("\n");

  const formattedProps = propsStr ? `\n${propsStr}\n` : "";

  if (hasChildren) {
    return `<${componentName}${formattedProps}>\n  {/* content */}\n</${componentName}>`;
  }

  return `<${componentName}${formattedProps}/>`;
}

function getPlaceholder(type: string): string {
  switch (type) {
    case "string":
      return "value";
    case "number":
      return "0";
    case "bool":
      return "true";
    case "func":
      return "() => {}";
    case "node":
      return "content";
    default:
      return "value";
  }
}
