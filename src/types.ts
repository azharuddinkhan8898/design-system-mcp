export interface PropDefinition {
  type: string;
  required: boolean;
  values?: (string | number | boolean)[];
  types?: string[];
  itemType?: string;
  shape?: Record<string, PropDefinition>;
  default?: unknown;
  description?: string;
}

export interface ComponentExample {
  name: string;
  props: Record<string, unknown>;
  code: string;
}

export interface ComponentDefinition {
  name: string;
  exportName: string;
  importStatement: string;
  category: string;
  description: string;
  usageGuidelines: string[];
  avoidGuidelines: string[];
  lastUpdated: string;
  owner: string;
  props: Record<string, PropDefinition>;
  examples: ComponentExample[];
  relatedComponents: string[];
}

export interface KnowledgeFile {
  $schema?: string;
  packageName: string;
  version: string;
  generatedAt: string;
  totalComponents: number;
  components: Record<string, ComponentDefinition>;
}
