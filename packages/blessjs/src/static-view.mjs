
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

const controls = new Set('button input label textarea select option optgroup output datalist fieldset legend'.split(' '))
const binary = new Set(['===','!==','==','!=','>','>=','<','<=','+','-','*','/','%','&&','||','??'])
const textMethods = new Set(['trim','trimStart','trimEnd','toLowerCase','toUpperCase'])
const inert = node => ['EmptyStatement','TSTypeAliasDeclaration','TSInterfaceDeclaration'].includes(node.type)
const safeKey = node => node.type === 'Identifier' && !['constructor','prototype','__proto__'].includes(node.name)

// A loader has already been serialized as plain JSON before either renderer
// calls the view. Track the names bound to those values, never arbitrary
// functions, computed keys, spreads, default parameters or impure expressions.
function bind(pattern, names, keys, forWidget = false) {
  if (pattern?.type === 'Identifier' && !keys) {
    names.add(pattern.name)
    return true
  }
  return pattern?.type === 'ObjectPattern' && pattern.properties.every(field =>
    field.type === 'ObjectProperty' && !field.computed && safeKey(field.key) &&
    (!keys || keys.has(field.key.name)) && (!forWidget || inputField(field.key)) &&
    bind(field.value, names, undefined, forWidget))
}

function expression(node, names) {
  if (literal(node)) return true
  switch (node?.type) {
    case 'Identifier': return names.has(node.name)
    case 'MemberExpression': case 'OptionalMemberExpression':
      return (node.computed ? node.property.type === 'NumericLiteral' : safeKey(node.property)) && expression(node.object,names)
    case 'CallExpression': case 'OptionalCallExpression': {
      // A validated JSON value cannot supply its own executable method.
      // Admit only fixed, locale-independent formatting on proven inputs.
      const {callee, arguments:args} = node
      if (!['MemberExpression','OptionalMemberExpression'].includes(callee.type) ||
          callee.computed || callee.property.type !== 'Identifier') return false
      const method = callee.property.name
      const fixed = method === 'toFixed' && (!args.length || (args.length === 1 &&
        args[0].type === 'NumericLiteral' && Number.isInteger(args[0].value) && args[0].value <= 100))
      return (fixed || (!args.length && textMethods.has(method))) && expression(callee.object,names)
    }
    case 'TSAsExpression': case 'TSSatisfiesExpression': case 'TSNonNullExpression':
      return expression(node.expression, names)
    case 'TemplateLiteral': return node.expressions.every(part => expression(part, names))
    case 'UnaryExpression': return ['!','-','+','typeof'].includes(node.operator) && expression(node.argument,names)
    case 'BinaryExpression': case 'LogicalExpression': return binary.has(node.operator) &&
      expression(node.left,names) && expression(node.right,names)
    case 'ConditionalExpression':
      return expression(node.test,names) && expression(node.consequent,names) && expression(node.alternate,names)
    default: return false
  }
}

function plainAttribute(attribute, names) {
  if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier') return false
  const name = attribute.name.name
  if (/^(?:on|data-bless|data-vessel)|^(?:ref|is|autoFocus|dangerouslySetInnerHTML|children|suppressHydrationWarning|contentEditable|httpEquiv)$/i.test(name)) return false
  const value = attribute.value
  return !value || literal(value) || (value.type === 'JSXExpressionContainer' && expression(value.expression,names))
}

function returnValue(fn, names) {
  if (!['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(fn.type) ||
      fn.async || fn.generator || fn.decorators?.length) return
  if (fn.body.type !== 'BlockStatement') return fn.body
  if (fn.body.directives.length) return
  const body = fn.body.body
  for (const node of body.slice(0,-1)) {
    if (inert(node)) continue
    if (node.type !== 'VariableDeclaration' || node.kind !== 'const') return
    for (const item of node.declarations) {
      if (!expression(item.init,names) || !bind(item.id,names)) return
    }
  }
  if (body.at(-1)?.type === 'ReturnStatement') return body.at(-1).argument
}

// An island reuses a real container in the author's markup. Hydrating a
// sibling's parent or inserting a wrapper could change CSS, form ownership
// or event propagation. Only a fixed, sole child qualifies.
const hosts = new Set('article aside div figure footer header li main nav section'.split(' '))
// This is just a scheduling hint. The AST and resolved input graph are
// always authoritative. In particular, PageProps<typeof load> is not a host.
const hostTag = new RegExp('<\\s*(?:' + [...hosts].join('|') + ')(?=[\\s>])')
export const possibleWidget = source => hostTag.test(source) && /<\s*[A-Z]/.test(source)
const ignored = node => node.type === 'JSXText' && /^[\t \r\n]*[\n\r][\t \r\n]*$/.test(node.value) ||
  node.type === 'JSXExpressionContainer' && node.expression.type === 'JSXEmptyExpression'

// A field can resolve to an inherited function on a JSON primitive or
// array. Use the same restriction for direct reads and destructuring.
function inputField(field) {
  return safeKey(field) && !(field.name in Object.prototype) &&
    ![String,Number,Boolean,Array].some(type =>
      typeof Object.getOwnPropertyDescriptor(type.prototype,field.name)?.value === 'function')
}

function propValue(node, names) {
  if (literal(node)) return node.type !== 'NumericLiteral' || Number.isFinite(node.value)
  if (node.type === 'Identifier') return names.has(node.name)
  if (['TSAsExpression','TSSatisfiesExpression','TSNonNullExpression'].includes(node.type))
    return propValue(node.expression,names)
  if (['MemberExpression','OptionalMemberExpression'].includes(node.type)) {
    if (node.computed ? node.property.type !== 'NumericLiteral' : !inputField(node.property)) return false
    return propValue(node.object,names)
  }
  return false
}

export function staticView(ast, layout = false, {loader=false, action=false, widgets, accepts, componentProps=false} = {}) {
  if (ast.program.directives.length || ast.comments?.some(comment => /@jsx/i.test(comment.value))) return false
  let fn
  for (const node of ast.program.body) {
    if (inert(node)) continue
    if (node.type === 'ImportDeclaration') {
      if (node.importKind === 'type') continue
      if (!node.specifiers.length && node.source.value.endsWith('.css')) continue
    }
    if (node.type !== 'ExportDefaultDeclaration' || fn) return false
    fn = node.declaration
  }
  if (!fn?.params || fn.params.length > 1) return false
  const names = new Set()
  if (layout) {
    const param = fn.params[0]
    if (param?.type !== 'ObjectPattern' || param.properties.length !== 1) return false
    const [prop] = param.properties
    if (prop.type !== 'ObjectProperty' || prop.computed || !prop.shorthand ||
        prop.value.type !== 'Identifier' || prop.value.name !== 'children') return false
  } else if (componentProps) {
    if (fn.params.length && !bind(fn.params[0],names)) return false
  } else if (fn.params.length) {
    const props = new Set()
    if (loader) props.add('data')
    if (action) props.add('actionData')
    if (!props.size || !bind(fn.params[0],names,props,!!widgets)) return false
  }
  const inputs = widgets && new Set(names)
  // An omitted attribute (e.g. aria-current={active ? 'page' : undefined})
  // needs no browser code. Keep the global out of serialized widget inputs.
  // The only other value bindings here are proven data and the view itself.
  if (fn.id?.name !== 'undefined') names.add('undefined')
  const root = returnValue(fn, names)
  if (!root || !['JSXElement', 'JSXFragment'].includes(root.type)) return false
  let slots = 0
  function visit(node, scope, form, fixed = true) {
    if (node.type === 'JSXText') return true
    if (node.type === 'JSXExpressionContainer') {
      if (layout && node.expression.type === 'Identifier' && node.expression.name === 'children') return ++slots === 1
      return node.expression.type === 'JSXEmptyExpression' || child(node.expression,scope,form)
    }
    if (node.type === 'JSXElement') {
      const { name, attributes } = node.openingElement
      if (name.type !== 'JSXIdentifier' || !attributes.every(attr=>plainAttribute(attr,scope))) return false
      if (accepts && /^[A-Z]/.test(name.name)) {
        // Custom components may receive only the same values already
        // allowed in JSX. Never pass the layout slot through a component
        // that might hide, move or repeat it.
        return !scope.has(name.name) && accepts(name.name) &&
          node.children.every(item=>ignored(item) || (!layout && (item.type === 'JSXText' ||
            (item.type === 'JSXExpressionContainer' && expression(item.expression,scope)))))
      }
      if (widgets && fixed && !form && hosts.has(name.name)) {
        const items = node.children.filter(node => !ignored(node))
        const only = items.length === 1 && items[0].type === 'JSXElement' && items[0]
        const tag = only && only.openingElement.name
        if (tag?.type === 'JSXIdentifier' && widgets.names.has(tag.name)) {
          if (scope.has(tag.name) || !only.children.every(ignored) ||
              !only.openingElement.attributes.every(a => plainAttribute(a,scope) &&
                a.name.name !== 'key' && safeKey({type:'Identifier',name:a.name.name}) &&
                (!a.value || propValue(a.value.expression ?? a.value, inputs)))) return false
          widgets.order.push(tag.name)
          return true
        }
      }
      if (name.name === 'form') {
        if (form || layout) return false
        form = true
      } else if (!elements.has(name.name) && !(form && controls.has(name.name))) return false
    } else if (node.type !== 'JSXFragment') return false
    return node.children.every(item=>visit(item,scope,form,fixed))
  }
  function child(node, scope, form) {
    if (expression(node,scope)) return true
    if (node.type === 'ConditionalExpression') return expression(node.test,scope) &&
      child(node.consequent,scope,form) && child(node.alternate,scope,form)
    if (node.type === 'LogicalExpression') return expression(node.left,scope) && child(node.right,scope,form)
    if (node.type === 'CallExpression') {
      const {callee,arguments:args} = node
      if (callee.type !== 'MemberExpression' || callee.computed || callee.property.name !== 'map' ||
          !expression(callee.object,scope) || args.length !== 1 || args[0].type !== 'ArrowFunctionExpression') return false
      const nested = new Set(scope)
      if (args[0].params.length > 2 || !args[0].params.every(p=>bind(p,nested))) return false
      const item = returnValue(args[0],nested)
      return !!item && child(item,nested,form)
    }
    return visit(node,scope,form,false)
  }
  return visit(root, names, false) && slots === (layout ? 1 : 0)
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
export function standardInputs(input, widgets, sdk) {
  let react = false
  for (const dep of input?.imports ?? []) {
    if (dep.external || dep.kind !== 'import-statement') return false
    if (dep.original === 'react/jsx-runtime' && /(?:^|\/)node_modules\/react\/jsx-runtime\.js$/.test(dep.path)) react = true
    else if (widgets && dep.original === 'react' && /(?:^|\/)node_modules\/react\/index\.js$/.test(dep.path)) continue
    else if (widgets && sdk && dep.path === sdk) continue
    else if (widgets?.has(dep.original)) continue
    else if (!dep.original?.endsWith('.css') || !dep.path.endsWith('.css')) return false
  }
  return react
}
