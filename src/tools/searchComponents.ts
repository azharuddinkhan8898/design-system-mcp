import type { KnowledgeFile } from "../types.js";

export function searchComponents(
  knowledge: KnowledgeFile,
  args: { query: string }
) {
  const query = args.query.toLowerCase();
  const words = query.split(/\s+/).filter((w) => w.length > 1);
  const components = Object.values(knowledge.components);

  const results: Array<{
    name: string;
    category: string;
    description: string;
    importStatement: string;
    matchedIn: string[];
    score: number;
  }> = [];

  for (const component of components) {
    let score = 0;
    const matchedIn: string[] = [];

    for (const word of words) {
      // Name match (highest priority)
      if (component.name.toLowerCase().includes(word)) {
        score += 10;
        matchedIn.push("name");
      }

      // Category match
      if (component.category.toLowerCase().includes(word)) {
        score += 5;
        matchedIn.push("category");
      }

      // Description match
      if (component.description.toLowerCase().includes(word)) {
        score += 3;
        matchedIn.push("description");
      }

      // Props match
      const propNames = Object.keys(component.props).join(" ").toLowerCase();
      if (propNames.includes(word)) {
        score += 2;
        matchedIn.push("props");
      }

      // Usage guidelines match
      const guidelines = component.usageGuidelines.join(" ").toLowerCase();
      if (guidelines.includes(word)) {
        score += 2;
        matchedIn.push("usageGuidelines");
      }

      // Examples match
      const exampleNames = component.examples
        .map((e) => e.name)
        .join(" ")
        .toLowerCase();
      if (exampleNames.includes(word)) {
        score += 1;
        matchedIn.push("examples");
      }
    }

    if (score > 0) {
      results.push({
        name: component.name,
        category: component.category,
        description: component.description || `${component.name} component`,
        importStatement: component.importStatement,
        matchedIn: [...new Set(matchedIn)],
        score,
      });
    }
  }

  results.sort((a, b) => b.score - a.score);

  return {
    query: args.query,
    totalResults: results.length,
    results: results.slice(0, 10),
  };
}
