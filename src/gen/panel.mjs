// I due registri che @elia97/pannello legge dal sito, nella forma del suo README.
import { existsSync } from 'node:fs'
import process from 'node:process'
import { Project, SyntaxKind } from 'ts-morph'

import { failing } from './hook-points.mjs'
import { isNameTaken } from './ts-morph-utils.mjs'

export const PANEL_PACKAGE = '@elia97/pannello'

const GUIDE = `the README of ${PANEL_PACKAGE}`

export const PANEL_REGISTRIES = {
  pages: { path: 'src/lib/panel/pages.ts', name: 'pages', define: 'definePanelPages' },
  collections: { path: 'src/lib/panel/collections.ts', name: 'collections', define: 'definePanelCollections' },
}

export const panelOn = () => process.env.OFFICINA_PANEL === '1'

const failSection = failing('gen:section panel registration failed', GUIDE)
const failCollection = failing('gen:collection panel registration failed', GUIDE)

function locateRegistry(project, root, { path, name, define }, fail) {
  if (!existsSync(`${root}/${path}`)) {
    fail(path, `missing — with ${PANEL_PACKAGE} among the dependencies, the generators register here`)
  }
  const source = project.addSourceFileAtPath(`${root}/${path}`)
  if (!source.getVariableStatement(name)?.hasExportKeyword()) fail(path, `no \`export const ${name}\``)
  const call = source.getVariableDeclaration(name)?.getInitializerIfKind(SyntaxKind.CallExpression)
  if (call?.getExpression().getText() !== define) fail(path, `\`${name}\` is not initialized with \`${define}(…)\``)
  const object = call.getArguments()[0]?.asKind(SyntaxKind.ObjectLiteralExpression)
  if (!object) fail(path, `the argument of \`${define}\` is not an object literal`)
  return { source, object }
}

export function assertPanelRegistries({ root, project = new Project() }) {
  const fail = failing('panel registry', GUIDE)
  for (const registry of Object.values(PANEL_REGISTRIES)) {
    if (existsSync(`${root}/${registry.path}`)) locateRegistry(project, root, registry, fail)
  }
}

const collectionKey = ({ camel, kebab }) => (kebab.includes('-') ? `'${kebab}'` : camel)

const property = (object, key) => object.getProperty(key)?.asKind(SyntaxKind.PropertyAssignment)

function pageSections(page, path, fail) {
  const body = page.getInitializerIfKind(SyntaxKind.ObjectLiteralExpression)
  const object = body && property(body, 'sections')?.getInitializerIfKind(SyntaxKind.ObjectLiteralExpression)
  if (!object) fail(path, `the page "${page.getName()}" has no \`sections: { … }\` object literal`)
  return object
}

function sectionNames(source, collection, section, fail, path) {
  const plain = { schema: `${section.camel}SectionSchema`, component: section.pascal }
  const prefixed = {
    schema: `${collection.camel}${section.pascal}SectionSchema`,
    component: `${collection.pascal}${section.pascal}`,
  }
  const taken = (names) => Object.values(names).find((name) => isNameTaken(source, name))
  if (!taken(plain)) return plain
  if (!taken(prefixed)) return prefixed
  return fail(path, `both \`${taken(plain)}\` and the prefixed \`${taken(prefixed)}\` are already taken`)
}

function locatePage(project, root, collection, section, fail) {
  const { path } = PANEL_REGISTRIES.pages
  const { source, object } = locateRegistry(project, root, PANEL_REGISTRIES.pages, fail)
  const page = property(object, collection.camel)
  const sections = page ? pageSections(page, path, fail) : undefined
  if (sections && property(sections, section.camel)) {
    fail(path, `section "${section.camel}" is already registered on the page "${collection.camel}"`)
  }
  return { source, object, sections, ...sectionNames(source, collection, section, fail, path) }
}

export function assertPanelSectionInjectable({ root, collection, section }) {
  locatePage(new Project(), root, collection, section, failSection)
}

export function assertPanelPageCreatable({ root, collection, section }) {
  const { path } = PANEL_REGISTRIES.pages
  const { object } = locatePage(new Project(), root, collection, section, failCollection)
  if (property(object, collection.camel)) failCollection(path, `the page "${collection.camel}" is already registered`)
}

export function injectPanelSection({ root, collection, section, sectionTitle, pageTitle }) {
  const project = new Project()
  const { source, object, sections, schema, component } = locatePage(project, root, collection, section, failSection)
  const imported = `${section.camel}SectionSchema`
  source.addImportDeclaration({
    moduleSpecifier: `@/lib/schemas/${collection.kebab}/${section.kebab}`,
    namedImports: [schema === imported ? imported : { name: imported, alias: schema }],
  })
  source.addImportDeclaration({
    moduleSpecifier: `@/components/${collection.kebab}/${section.kebab}.astro`,
    defaultImport: component,
  })
  const entry =
    `{ title: '${sectionTitle}', file: 'src/content/${collection.kebab}/${section.kebab}.yml', ` +
    `schema: ${schema}(), component: ${component} }`
  const target =
    sections ??
    pageSections(
      object.addPropertyAssignment({ name: collection.camel, initializer: `{ title: '${pageTitle}', sections: {} }` }),
      PANEL_REGISTRIES.pages.path,
      failSection,
    )
  target.addPropertyAssignment({ name: section.camel, initializer: entry })
  project.saveSync()
}

export const entryComponent = ({ kebab }) => `src/components/${kebab}/${kebab}-entry.astro`

function locateCollections(project, root, collection) {
  const { path } = PANEL_REGISTRIES.collections
  const { source, object } = locateRegistry(project, root, PANEL_REGISTRIES.collections, failCollection)
  if (property(object, collection.camel) || property(object, `'${collection.kebab}'`)) {
    failCollection(path, `a collection named "${collection.kebab}" is already registered`)
  }
  for (const name of [`${collection.camel}Schema`, `${collection.pascal}Entry`]) {
    if (isNameTaken(source, name)) {
      failCollection(path, `the identifier \`${name}\` is already taken — the injected import would collide`)
    }
  }
  return { source, object }
}

export function assertPanelCollectionInjectable({ root, collection }) {
  locateCollections(new Project(), root, collection)
}

export function injectPanelCollection({ root, collection, title, document }) {
  const project = new Project()
  const { source, object } = locateCollections(project, root, collection)
  const schema = `${collection.camel}Schema`
  const component = `${collection.pascal}Entry`
  source.addImportDeclaration({ moduleSpecifier: `@/lib/schemas/${collection.kebab}`, namedImports: [schema] })
  source.addImportDeclaration({
    moduleSpecifier: entryComponent(collection).replace(/^src\//, '@/'),
    defaultImport: component,
  })
  object.addPropertyAssignment({
    name: collectionKey(collection),
    initializer:
      `{ title: '${title}', folder: 'src/content/${collection.kebab}', ` +
      `format: '${document ? 'markdown' : 'yaml'}', schema: ${schema}, component: ${component} }`,
  })
  project.saveSync()
}
