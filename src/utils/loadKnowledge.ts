import * as fs from "node:fs";
import * as path from "node:path";
import type { KnowledgeFile } from "../types.js";

export function loadKnowledge(): KnowledgeFile {
  const knowledgePath = process.env.KNOWLEDGE_PATH;

  if (!knowledgePath) {
    process.stderr.write(
      "Error: KNOWLEDGE_PATH environment variable is required.\n" +
        "Set it to the path of your design system knowledge JSON file.\n" +
        'Example: KNOWLEDGE_PATH="./node_modules/package/knowledge/knowledge.json"\n'
    );
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), knowledgePath);

  if (!fs.existsSync(resolved)) {
    process.stderr.write(
      `Error: Knowledge file not found at: ${resolved}\n` +
        `Resolved from KNOWLEDGE_PATH="${knowledgePath}" relative to CWD="${process.cwd()}"\n`
    );
    process.exit(1);
  }

  try {
    const content = fs.readFileSync(resolved, "utf-8");
    const knowledge: KnowledgeFile = JSON.parse(content);

    if (!knowledge.components || typeof knowledge.components !== "object") {
      process.stderr.write(
        `Error: Invalid knowledge file format. Expected "components" object.\n`
      );
      process.exit(1);
    }

    return knowledge;
  } catch (e) {
    process.stderr.write(
      `Error: Failed to parse knowledge file at ${resolved}: ${(e as Error).message}\n`
    );
    process.exit(1);
  }
}
