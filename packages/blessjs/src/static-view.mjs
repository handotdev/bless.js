
import { parsePage } from './split.mjs'

// Prove that a direct visit only needs HTML. A missed optimization costs some
// bytes. A false positive could silently turn off a component or a side effect.
// In particular, searching for hook names or "onClick" is not sufficient.
const elements = new Set((
  'a abbr address article aside b bdi bdo blockquote br caption cite code col colgroup ' +
  'data dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 ' +
  'header hgroup hr i img ins kbd li main mark meta nav ol p picture pre q rp rt ruby ' +
  's samp section small source span strong sub summary sup table tbody td tfoot th thead ' +
  'time title tr u ul var wbr'
).split(' '))

const literal = value => ['StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NullLiteral'].includes(value?.type)

function plainAttribute(attribute) {
  if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier') return false
  const name = attribute.name.name
  if (/^(?:on|data-bless)|^(?:ref|is|autoFocus|dangerouslySetInnerHTML|children|suppressHydrationWarning|contentEditable|httpEquiv)$/i.test(name)) return false
  const value = attribute.value
  return !value || literal(value) || (value.type === 'JSXExpressionContainer' && literal(value.expression))
}

function bodyOf(fn) {
  if (!['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(fn.type) ||
      fn.async || fn.generator || fn.decorators?.length) return
  if (fn.body.type !== 'BlockStatement') return fn.body
  if (fn.body.directives.length || fn.body.body.length !== 1) return
  const [statement] = fn.body.body
  if (statement.type === 'ReturnStatement') return statement.argument
}

export function staticView(ast, layout = false) {
  if (ast.program.directives.length || ast.comments?.some(comment => /@jsx/i.test(comment.value))) return false
  let fn
  for (const node of ast.program.body) {
    if (node.type === 'EmptyStatement' || node.type === 'TSTypeAliasDeclaration' || node.type === 'TSInterfaceDeclaration') continue
    if (node.type === 'ImportDeclaration') {
      if (node.importKind === 'type') continue
      if (!node.specifiers.length && /^\.\.?\//.test(node.source.value) && node.source.value.endsWith('.css')) continue
    }
    if (node.type !== 'ExportDefaultDeclaration' || fn) return false
    fn = node.declaration
  }
  if (!fn) return false
  const root = bodyOf(fn)
  if (!root || !['JSXElement', 'JSXFragment'].includes(root.type) || fn.params.length !== (layout ? 1 : 0)) return false
  if (layout) {
    const [param] = fn.params
    if (param.type !== 'ObjectPattern' || param.properties.length !== 1) return false
    const [prop] = param.properties
    if (prop.type !== 'ObjectProperty' || prop.computed || !prop.shorthand ||
        prop.value.type !== 'Identifier' || prop.value.name !== 'children') return false
  }
  let slots = 0
  function visit(node) {
    if (node.type === 'JSXText') return true
    if (node.type === 'JSXExpressionContainer') {
      const expr = node.expression
      if (layout && expr.type === 'Identifier' && expr.name === 'children') return ++slots === 1
      return expr.type === 'JSXEmptyExpression' || literal(expr)
    }
    if (node.type === 'JSXElement') {
      const { name, attributes } = node.openingElement
      if (name.type !== 'JSXIdentifier' || !elements.has(name.name) || !attributes.every(plainAttribute)) return false
    } else if (node.type !== 'JSXFragment') return false
    return node.children.every(visit)
  }
  return visit(root) && slots === (layout ? 1 : 0)
}

// Choose a document template once per route in the standalone renderer.
// Keep the same source for metadata handling on both branches. Projects
// with no HTML-only pages get the original interactive function, so their
// generated server and signed executable remain byte-for-byte stable.
// Only the framework-owned module is linked this way. If the document
// function changes shape, use the complete runtime implementation.
export function specializeDocument(source, routes) {
  const pages = routes.filter(route => route.kind === 'page')
  if (pages.some(page => !Array.isArray(page.js))) return source
  const program = parsePage(source, 'document.mjs').program
  const renderer = program.body.find(node => node.declaration?.id?.name === 'prepareDocument')?.declaration
  const template = renderer?.body?.body?.at(-1)
  const view = template?.argument
  const body = view?.body?.body
  const guard = body?.at(-2), output = body?.at(-1)
  if (template?.type !== 'ReturnStatement' || view?.type !== 'ArrowFunctionExpression' ||
      view.async || view.params.length !== 2 || view.params[0].name !== 'markup' || view.params[1].name !== 'state' ||
      guard?.type !== 'IfStatement' || guard.alternate || guard.consequent.type !== 'ReturnStatement' ||
      output?.type !== 'ReturnStatement' || source.slice(guard.test.start, guard.test.end) !== '!route.js.length')
    return source
  const interactive = source.slice(template.start, guard.start) + source.slice(output.start)
  if (pages.every(page => page.js.length))
    return source.slice(0, template.start) + interactive
  const plain = 'return markup => ' + source.slice(view.body.start, guard.start) +
    source.slice(guard.consequent.start, guard.consequent.end) + '\n  }'
  const mixed = pages.some(page => page.js.length)
  return source.slice(0, template.start) + (mixed
    ? 'if (!route.js.length) ' + plain + '\n  ' + interactive
    : plain + source.slice(template.end))
}

// Check the resolved graph too. A tsconfig can supply a different JSX
// runtime or redirect an import to a file with executable code.
export function standardInputs(input) {
  let react = false
  for (const dep of input?.imports ?? []) {
    if (dep.external || dep.kind !== 'import-statement') return false
    if (dep.original === 'react/jsx-runtime' && /(?:^|\/)node_modules\/react\/jsx-runtime\.js$/.test(dep.path)) react = true
    else if (!dep.original?.endsWith('.css') || !dep.path.endsWith('.css')) return false
  }
  return react
}
