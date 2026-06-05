#!/usr/bin/env node

/**
 *
 * Parses component source files, PropTypes, stories, and documentation assets
 * to produce a comprehensive knowledge/knowledge.json for the Design System MCP.
 *
 * Usage: node scripts/generate-knowledge.js
 */

const fs = require('fs')
const path = require('path')
const parser = require('@babel/parser')
const traverse = require('@babel/traverse').default || require('@babel/traverse')

const SRC_DIR = path.resolve(__dirname, '..', 'src')
const OUTPUT_DIR = path.resolve(__dirname, '..', 'knowledge')
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'knowledge.json')
const PKG = require(path.resolve(__dirname, '..', 'package.json'))

// ---------------------------------------------------------------------------
// 1. Parse src/index.js to get canonical component exports
// ---------------------------------------------------------------------------

function parseExports() {
  const indexPath = path.join(SRC_DIR, 'index.js')
  const content = fs.readFileSync(indexPath, 'utf-8')
  const exports = []

  // Match: export { Name } from './Path/File'
  const regex = /export\s*\{\s*(\w+)\s*\}\s*from\s*['"]\.\/([^'"]+)['"]/g
  let match
  while ((match = regex.exec(content)) !== null) {
    const exportName = match[1]
    const importPath = match[2]
    // Resolve to actual file path (add .jsx extension)
    const filePath = path.join(SRC_DIR, importPath + '.jsx')
    const filePathAlt = path.join(SRC_DIR, importPath + '.js')
    const resolvedPath = fs.existsSync(filePath) ? filePath : fs.existsSync(filePathAlt) ? filePathAlt : filePath
    exports.push({ exportName, importPath, filePath: resolvedPath })
  }

  return exports
}

// ---------------------------------------------------------------------------
// 2. Parse component JSX file for PropTypes, defaultProps, and imports
// ---------------------------------------------------------------------------

function parseAST(filePath) {
  const code = fs.readFileSync(filePath, 'utf-8')
  return parser.parse(code, {
    sourceType: 'module',
    plugins: ['jsx', 'classProperties', 'objectRestSpread', 'optionalChaining', 'nullishCoalescingOperator']
  })
}

function extractPropTypes(ast, componentName) {
  const props = {}

  traverse(ast, {
    AssignmentExpression(nodePath) {
      const { left, right } = nodePath.node
      // Match: ComponentName.propTypes = { ... }
      if (
        left.type === 'MemberExpression' &&
        left.object.name === componentName &&
        left.property.name === 'propTypes' &&
        right.type === 'ObjectExpression'
      ) {
        for (const prop of right.properties) {
          if (prop.type !== 'ObjectProperty' && prop.type !== 'Property') continue
          const propName = prop.key.name || prop.key.value
          props[propName] = parsePropTypeValue(prop.value)
        }
      }
    }
  })

  return props
}

function parsePropTypeValue(node) {
  const result = { type: 'any', required: false }

  if (!node) return result

  // Handle PropTypes.xxx.isRequired
  if (node.type === 'MemberExpression' && node.property.name === 'isRequired') {
    const inner = parsePropTypeValue(node.object)
    inner.required = true
    return inner
  }

  // Handle PropTypes.xxx
  if (node.type === 'MemberExpression' && node.object.name === 'PropTypes') {
    result.type = node.property.name
    return result
  }

  // Handle PropTypes.oneOf([...])
  if (node.type === 'CallExpression') {
    const callee = node.callee
    if (callee.type === 'MemberExpression') {
      // PropTypes.oneOf([...]).isRequired is handled above
      if (callee.object.name === 'PropTypes') {
        result.type = callee.property.name
        if (callee.property.name === 'oneOf' && node.arguments[0]) {
          result.values = extractArrayValues(node.arguments[0])
        }
        if (callee.property.name === 'oneOfType' && node.arguments[0]) {
          result.types = extractOneOfTypeValues(node.arguments[0])
        }
        if (callee.property.name === 'arrayOf' && node.arguments[0]) {
          result.itemType = parsePropTypeValue(node.arguments[0]).type
        }
        if (callee.property.name === 'shape' && node.arguments[0]) {
          result.shape = extractShapeProps(node.arguments[0])
        }
        return result
      }

      // Handle PropTypes.oneOf([...]).isRequired via chained calls
      if (callee.object.type === 'MemberExpression' && callee.object.object.name === 'PropTypes') {
        result.type = callee.object.property.name
        if (callee.object.property.name === 'oneOf' && node.arguments[0]) {
          result.values = extractArrayValues(node.arguments[0])
        }
        return result
      }
    }

    // Handle chained: PropTypes.oneOf([...]).isRequired (as CallExpression)
    if (callee.type === 'MemberExpression' && callee.property.name === 'isRequired') {
      const inner = parsePropTypeValue(callee.object)
      inner.required = true
      return inner
    }
  }

  return result
}

function extractArrayValues(node) {
  if (node.type !== 'ArrayExpression') return []
  return node.elements
    .filter(el => el)
    .map(el => {
      if (el.type === 'StringLiteral') return el.value
      if (el.type === 'NumericLiteral') return el.value
      if (el.type === 'BooleanLiteral') return el.value
      return String(el.value || el.name || 'unknown')
    })
}

function extractOneOfTypeValues(node) {
  if (node.type !== 'ArrayExpression') return []
  return node.elements.filter(el => el).map(el => parsePropTypeValue(el).type)
}

function extractShapeProps(node) {
  if (node.type !== 'ObjectExpression') return {}
  const shape = {}
  for (const prop of node.properties) {
    if (prop.type !== 'ObjectProperty' && prop.type !== 'Property') continue
    const name = prop.key.name || prop.key.value
    shape[name] = parsePropTypeValue(prop.value)
  }
  return shape
}

function extractDefaultProps(ast, componentName) {
  const defaults = {}

  traverse(ast, {
    AssignmentExpression(nodePath) {
      const { left, right } = nodePath.node
      if (
        left.type === 'MemberExpression' &&
        left.object.name === componentName &&
        left.property.name === 'defaultProps' &&
        right.type === 'ObjectExpression'
      ) {
        for (const prop of right.properties) {
          if (prop.type !== 'ObjectProperty' && prop.type !== 'Property') continue
          const propName = prop.key.name || prop.key.value
          defaults[propName] = extractLiteralValue(prop.value)
        }
      }
    }
  })

  return defaults
}

function extractLiteralValue(node) {
  if (!node) return undefined
  if (node.type === 'StringLiteral') return node.value
  if (node.type === 'NumericLiteral') return node.value
  if (node.type === 'BooleanLiteral') return node.value
  if (node.type === 'NullLiteral') return null
  if (node.type === 'ArrayExpression') return node.elements.map(extractLiteralValue)
  if (node.type === 'ObjectExpression') {
    const obj = {}
    for (const prop of node.properties) {
      if (prop.key) {
        obj[prop.key.name || prop.key.value] = extractLiteralValue(prop.value)
      }
    }
    return obj
  }
  if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
    return '() => {}'
  }
  if (node.type === 'Identifier') {
    if (node.name === 'undefined') return undefined
    return `[${node.name}]`
  }
  return undefined
}

function extractInternalImports(ast) {
  const related = []
  traverse(ast, {
    ImportDeclaration(nodePath) {
      const source = nodePath.node.source.value
      // Only track relative imports within the project (sibling components)
      if (source.startsWith('../') && !source.includes('assets') && !source.includes('common') && !source.includes('utils') && !source.includes('hooks') && !source.includes('styles')) {
        for (const specifier of nodePath.node.specifiers) {
          if (specifier.type === 'ImportSpecifier' || specifier.type === 'ImportDefaultSpecifier') {
            const name = specifier.local.name
            // Filter out non-component imports (lowercase first letter, utilities)
            if (name[0] === name[0].toUpperCase() && name !== 'React' && name !== 'PropTypes') {
              related.push(name)
            }
          }
        }
      }
    }
  })
  return [...new Set(related)]
}

// ---------------------------------------------------------------------------
// 3. Load Doc assets
// ---------------------------------------------------------------------------

function loadDocAsset(componentDir, componentName) {
  // Try common patterns for doc file location
  const patterns = [
    path.join(componentDir, 'assets', `${componentName}Doc.js`),
    path.join(componentDir, 'assets', `${componentName}Doc.jsx`)
  ]

  for (const docPath of patterns) {
    if (fs.existsSync(docPath)) {
      try {
        // Doc files use `export default` — read as text, strip export, and evaluate
        let content = fs.readFileSync(docPath, 'utf-8')
        // Remove ES module export statements
        content = content.replace(/export\s+default\s+\w+\s*;?\s*$/, '')
        content = content.replace(/export\s*\{[^}]*\}\s*;?\s*$/, '')
        // Evaluate the array expression by finding the variable assignment
        const varMatch = content.match(/(?:const|let|var)\s+(\w+)\s*=\s*/)
        if (varMatch) {
          const varName = varMatch[1]
          // Use Function constructor to safely evaluate (no file system access)
          const fn = new Function(`${content}\nreturn ${varName};`)
          const docArray = fn()
          return parseDocArray(docArray)
        }
        return null
      } catch (e) {
        console.warn(`  Warning: Could not load doc asset ${docPath}: ${e.message}`)
        return null
      }
    }
  }

  return null
}

function parseDocArray(docArray) {
  if (!Array.isArray(docArray)) return null

  const result = {
    description: '',
    usageGuidelines: [],
    avoidGuidelines: [],
    lastUpdated: '',
    owner: '',
    propDescriptions: {}
  }

  for (const section of docArray) {
    switch (section.type) {
      case 'pills':
        if (section.pills) {
          for (const pill of section.pills) {
            if (pill.key && pill.key.includes('Last Update')) result.lastUpdated = pill.value
            if (pill.key && pill.key.includes('Owner')) result.owner = pill.value
          }
        }
        break

      case 'descriptionSection':
        if (section.header && section.header.toUpperCase().includes('INTRODUCTION')) {
          result.description = (section.content || [])
            .map(c => c.paragraph || '')
            .filter(Boolean)
            .join(' ')
        }
        break

      case 'listSection':
        if (section.header && section.header.toUpperCase().includes('USAGE')) {
          result.usageGuidelines = (section.content || [])
            .map(c => c.paragraph || '')
            .filter(Boolean)
        } else if (section.header && section.header.toUpperCase().includes('AVOID')) {
          result.avoidGuidelines = (section.content || [])
            .map(c => c.paragraph || '')
            .filter(Boolean)
        }
        break

      case 'table':
        if (section.header && section.header.toUpperCase().includes('PROP') && section.table) {
          const headers = (section.table.headers || []).map(h => h.toLowerCase())
          const nameIdx = headers.findIndex(h => h.includes('name'))
          const descIdx = headers.findIndex(h => h.includes('description'))
          if (nameIdx >= 0 && descIdx >= 0 && section.table.rows) {
            for (const row of section.table.rows) {
              if (row[nameIdx] && row[descIdx]) {
                result.propDescriptions[row[nameIdx]] = row[descIdx]
              }
            }
          }
        }
        break
    }
  }

  return result
}

// ---------------------------------------------------------------------------
// 4. Parse stories files
// ---------------------------------------------------------------------------

function parseStories(componentDir, componentName) {
  const patterns = [
    path.join(componentDir, `${componentName}.stories.jsx`),
    path.join(componentDir, `${componentName}.stories.js`)
  ]

  let storiesPath = null
  for (const p of patterns) {
    if (fs.existsSync(p)) {
      storiesPath = p
      break
    }
  }

  if (!storiesPath) return { category: '', examples: [] }

  try {
    const ast = parseAST(storiesPath)
    let category = ''
    const examples = []

    traverse(ast, {
      ExportDefaultDeclaration(nodePath) {
        const decl = nodePath.node.declaration
        if (decl.type === 'ObjectExpression') {
          for (const prop of decl.properties) {
            if (prop.key && prop.key.name === 'title' && prop.value.type === 'StringLiteral') {
              category = prop.value.value
            }
          }
        }
      },

      // Match: ExportName.args = { ... }
      ExpressionStatement(nodePath) {
        const expr = nodePath.node.expression
        if (
          expr.type === 'AssignmentExpression' &&
          expr.left.type === 'MemberExpression' &&
          expr.left.property.name === 'args' &&
          expr.right.type === 'ObjectExpression'
        ) {
          const storyName = expr.left.object.name
          if (storyName && storyName !== 'Template') {
            const props = {}
            for (const prop of expr.right.properties) {
              if (prop.type !== 'ObjectProperty' && prop.type !== 'Property') continue
              const key = prop.key.name || prop.key.value
              const value = extractLiteralValue(prop.value)
              if (value !== undefined) {
                props[key] = value
              }
            }
            examples.push({
              name: storyName,
              props
            })
          }
        }
      }
    })

    return { category, examples }
  } catch (e) {
    console.warn(`  Warning: Could not parse stories for ${componentName}: ${e.message}`)
    return { category: '', examples: [] }
  }
}

// ---------------------------------------------------------------------------
// 5. Generate code snippet from example props
// ---------------------------------------------------------------------------

function generateCodeSnippet(componentName, props) {
  const propEntries = Object.entries(props).filter(([key]) => key !== 'children')
  const children = props.children

  let propsStr = propEntries
    .map(([key, value]) => {
      if (typeof value === 'boolean') return value ? `  ${key}` : `  ${key}={false}`
      if (typeof value === 'number') return `  ${key}={${value}}`
      if (typeof value === 'string') return `  ${key}="${value}"`
      return `  ${key}={${JSON.stringify(value)}}`
    })
    .join('\n')

  if (propsStr) propsStr = '\n' + propsStr + '\n'

  if (children) {
    return `<${componentName}${propsStr}>\n  ${children}\n</${componentName}>`
  }
  return `<${componentName}${propsStr}/>`
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  console.log('Generating design system knowledge JSON...')
  console.log(`Package: ${PKG.name} v${PKG.version}`)

  const exports = parseExports()
  console.log(`Found ${exports.length} exported components\n`)

  const components = {}

  for (const { exportName, importPath, filePath } of exports) {
    process.stdout.write(`Processing: ${exportName}...`)

    if (!fs.existsSync(filePath)) {
      console.log(' SKIP (file not found)')
      continue
    }

    // Determine component directory
    const componentDir = path.dirname(filePath)

    // Parse JSX file
    let ast
    try {
      ast = parseAST(filePath)
    } catch (e) {
      console.log(` ERROR parsing: ${e.message}`)
      continue
    }

    // Extract PropTypes
    const propTypes = extractPropTypes(ast, exportName)
    const defaultProps = extractDefaultProps(ast, exportName)
    const relatedComponents = extractInternalImports(ast)

    // Load documentation asset (try component name without path suffix)
    const docData = loadDocAsset(componentDir, exportName)

    // Parse stories
    const { category, examples } = parseStories(componentDir, exportName)

    // Merge prop data
    const props = {}
    for (const [propName, propDef] of Object.entries(propTypes)) {
      props[propName] = {
        type: propDef.type,
        required: propDef.required,
        ...(propDef.values && { values: propDef.values }),
        ...(propDef.types && { types: propDef.types }),
        ...(propDef.itemType && { itemType: propDef.itemType }),
        ...(propDef.shape && { shape: propDef.shape }),
        ...(defaultProps[propName] !== undefined && { default: defaultProps[propName] }),
        ...(docData && docData.propDescriptions[propName] && { description: docData.propDescriptions[propName] })
      }
    }

    // Build examples with code snippets
    const examplesWithCode = examples.map(ex => ({
      name: ex.name,
      props: ex.props,
      code: generateCodeSnippet(exportName, ex.props)
    }))

    // Assemble component entry
    components[exportName] = {
      name: exportName,
      exportName,
      importStatement: `import { ${exportName} } from '${PKG.name}'`,
      category: category || 'Uncategorized',
      description: docData ? docData.description : '',
      usageGuidelines: docData ? docData.usageGuidelines : [],
      avoidGuidelines: docData ? docData.avoidGuidelines : [],
      lastUpdated: docData ? docData.lastUpdated : '',
      owner: docData ? docData.owner : '',
      props,
      examples: examplesWithCode,
      relatedComponents
    }

    console.log(` OK (${Object.keys(props).length} props, ${examplesWithCode.length} examples)`)
  }

  // Build output
  const knowledge = {
    $schema: 'knowledge-schema.json',
    packageName: PKG.name,
    version: PKG.version,
    generatedAt: new Date().toISOString(),
    totalComponents: Object.keys(components).length,
    components
  }

  // Write output
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(knowledge, null, 2), 'utf-8')

  console.log(`\nDone! Generated knowledge for ${knowledge.totalComponents} components`)
  console.log(`Output: ${OUTPUT_FILE}`)
}

main()
