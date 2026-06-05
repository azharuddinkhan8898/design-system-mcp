import type { KnowledgeFile } from "../types.js";

export function listComponents(
  knowledge: KnowledgeFile,
  args: { category?: string }
) {
  const components = Object.values(knowledge.components);

  let filtered = components;
  if (args.category) {
    const query = args.category.toLowerCase();
    filtered = components.filter((c) =>
      c.category.toLowerCase().includes(query)
    );
  }

  const result = filtered.map((c) => ({
    name: c.name,
    category: c.category,
    description: c.description || `${c.name} component`,
    importStatement: c.importStatement,
    propsCount: Object.keys(c.props).length,
    examplesCount: c.examples.length,
  }));

  return {
    packageName: knowledge.packageName,
    version: knowledge.version,
    totalComponents: result.length,
    components: result,
  };
}
