import type { KnowledgeFile, ComponentDefinition } from "../types.js";

export function getComponentFromCode(
  knowledge: KnowledgeFile,
  args: { code?: string; description?: string }
) {
  if (args.code) {
    return detectComponentsInCode(knowledge, args.code);
  }

  if (args.description) {
    return suggestComponentsForDescription(knowledge, args.description);
  }

  return {
    error:
      'Either "code" (JSX snippet) or "description" (what you need) parameter is required.',
  };
}

function detectComponentsInCode(knowledge: KnowledgeFile, code: string) {
  const componentNames = Object.keys(knowledge.components);
  const detected: Array<{
    name: string;
    importStatement: string;
    propsUsed: string[];
    missingRequiredProps: string[];
    unknownProps: string[];
  }> = [];

  for (const name of componentNames) {
    // Check if component tag appears in code: <ComponentName or <ComponentName>
    const tagRegex = new RegExp(`<${name}[\\s/>]`, "g");
    if (!tagRegex.test(code)) continue;

    const component = knowledge.components[name];

    // Extract props used in the code for this component
    // Match props in JSX: propName="value" or propName={value} or propName (boolean shorthand)
    const propsUsed: string[] = [];
    const componentSection = extractComponentSection(code, name);

    if (componentSection) {
      const propRegex = /\s(\w+)(?:=(?:"[^"]*"|{[^}]*}|\w+)|\s|\/?>)/g;
      let match;
      while ((match = propRegex.exec(componentSection)) !== null) {
        const propName = match[1];
        if (
          propName &&
          propName !== "className" &&
          !propName.startsWith("data-")
        ) {
          propsUsed.push(propName);
        }
      }
    }

    // Find missing required props
    const requiredProps = Object.entries(component.props)
      .filter(([, def]) => def.required)
      .map(([name]) => name);
    const missingRequiredProps = requiredProps.filter(
      (p) => !propsUsed.includes(p) && p !== "children"
    );

    // Find unknown props
    const validProps = Object.keys(component.props);
    const unknownProps = propsUsed.filter(
      (p) =>
        !validProps.includes(p) &&
        p !== "key" &&
        p !== "ref" &&
        p !== "className" &&
        !p.startsWith("data-") &&
        !p.startsWith("aria-")
    );

    detected.push({
      name,
      importStatement: component.importStatement,
      propsUsed: [...new Set(propsUsed)],
      missingRequiredProps,
      unknownProps,
    });
  }

  if (detected.length === 0) {
    return {
      message: "No design system components detected in the provided code.",
      hint: "Make sure you're using component names that match the design system exports.",
    };
  }

  return {
    detectedComponents: detected,
    importStatements: detected.map((d) => d.importStatement),
  };
}

function extractComponentSection(code: string, componentName: string): string {
  const startRegex = new RegExp(`<${componentName}[\\s/>]`);
  const startMatch = startRegex.exec(code);
  if (!startMatch) return "";

  // Get from the opening tag to the next > or />
  const startIdx = startMatch.index;
  const closingIdx = code.indexOf(">", startIdx);
  if (closingIdx === -1) return code.slice(startIdx);
  return code.slice(startIdx, closingIdx + 1);
}

function suggestComponentsForDescription(
  knowledge: KnowledgeFile,
  description: string
) {
  const query = description.toLowerCase();
  const words = query.split(/\s+/).filter((w) => w.length > 2);
  const components = Object.values(knowledge.components);

  const scored: Array<{ component: ComponentDefinition; score: number }> = [];

  for (const component of components) {
    let score = 0;
    const searchText = [
      component.name,
      component.description,
      component.category,
      ...component.usageGuidelines,
      ...Object.keys(component.props),
    ]
      .join(" ")
      .toLowerCase();

    for (const word of words) {
      if (component.name.toLowerCase().includes(word)) score += 10;
      if (component.category.toLowerCase().includes(word)) score += 5;
      if (component.description.toLowerCase().includes(word)) score += 3;
      if (searchText.includes(word)) score += 1;
    }

    if (score > 0) {
      scored.push({ component, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const topResults = scored.slice(0, 5);

  if (topResults.length === 0) {
    return {
      message: `No components found matching "${description}".`,
      allCategories: [
        ...new Set(components.map((c) => c.category)),
      ].sort(),
    };
  }

  return {
    suggestions: topResults.map(({ component, score }) => ({
      name: component.name,
      category: component.category,
      description: component.description,
      importStatement: component.importStatement,
      relevanceScore: score,
      requiredProps: Object.entries(component.props)
        .filter(([, def]) => def.required)
        .map(([name]) => name),
    })),
  };
}
