import type { KnowledgeFile } from "../types.js";

export function getRelatedComponents(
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

  // Direct relationships from imports
  const directRelated = component.relatedComponents
    .filter((name) => knowledge.components[name])
    .map((name) => ({
      name,
      category: knowledge.components[name].category,
      description: knowledge.components[name].description,
      importStatement: knowledge.components[name].importStatement,
      relationship: "direct" as const,
    }));

  // Find reverse relationships (components that import this one)
  const reverseRelated: Array<{
    name: string;
    category: string;
    description: string;
    importStatement: string;
    relationship: "reverse";
  }> = [];

  for (const [name, comp] of Object.entries(knowledge.components)) {
    if (name === component.name) continue;
    if (comp.relatedComponents.includes(component.name)) {
      reverseRelated.push({
        name,
        category: comp.category,
        description: comp.description,
        importStatement: comp.importStatement,
        relationship: "reverse",
      });
    }
  }

  // Same category (siblings)
  const sameCategory = Object.values(knowledge.components)
    .filter(
      (c) =>
        c.name !== component.name &&
        c.category === component.category &&
        !directRelated.some((d) => d.name === c.name) &&
        !reverseRelated.some((r) => r.name === c.name)
    )
    .map((c) => ({
      name: c.name,
      category: c.category,
      description: c.description,
      importStatement: c.importStatement,
      relationship: "sameCategory" as const,
    }));

  return {
    component: component.name,
    category: component.category,
    relatedComponents: [
      ...directRelated,
      ...reverseRelated,
      ...sameCategory.slice(0, 5),
    ],
  };
}
