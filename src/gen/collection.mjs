import { isValidIdentifier } from './identifier.mjs'
import { assertInjectable, injectCollection } from './inject-config.mjs'
import { assertPanelCollectionInjectable, entryComponent, injectPanelCollection, panelOn } from './panel.mjs'
import { postGenAction } from './post-gen.mjs'
import { casings } from './section-targets.mjs'
import { sectionedCollectionActions, sectionedCollectionPrompts } from './sectioned-collection.mjs'

function flatCollectionActions(plop, answers, root) {
  const tpl = 'templates/collection'
  const panel = panelOn()
  const collection = casings(plop, answers.name)
  return [
    () => {
      assertInjectable({ root, camel: collection.camel, kebab: collection.kebab })
      if (panel) assertPanelCollectionInjectable({ root, collection })
      return 'content.config.ts contract checks passed'
    },
    {
      type: 'add',
      path: 'src/lib/schemas/{{dashCase name}}.ts',
      templateFile: `${tpl}/schema.ts.hbs`,
      data: { panel },
    },
    {
      type: 'add',
      path: answers.document ? 'src/content/{{dashCase name}}/example.md' : 'src/content/{{dashCase name}}/example.yml',
      templateFile: answers.document ? `${tpl}/doc.md.hbs` : `${tpl}/data.yml.hbs`,
    },
    ...(panel ? [{ type: 'add', path: entryComponent(collection), templateFile: `${tpl}/entry.astro.hbs` }] : []),
    () => {
      const { document } = answers
      injectCollection({ root, camel: collection.camel, kebab: collection.kebab, document })
      if (panel) {
        const title = plop.getHelper('sentenceCase')(answers.name)
        injectPanelCollection({ root, collection, title, document })
      }
      return `injected collection in content.config.ts${panel ? ' and the panel' : ''}: ${answers.name}`
    },
    postGenAction(root),
  ]
}

export default function collectionGenerator(plop) {
  const root = process.cwd()
  plop.setGenerator('collection', {
    description: 'New content collection (YAML data, MD documents, or a page built from sections)',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'Collection name (e.g. services, blog):',
        validate: (value) => {
          const camel = plop.getHelper('camelCase')(String(value))
          if (!camel) return 'Collection name is required'
          if (!isValidIdentifier(camel)) {
            return `"${value}" would generate an invalid identifier (const ${camel}) — use ASCII letters/digits, starting with a letter, not a JS reserved word`
          }
          return true
        },
      },
      {
        type: 'confirm',
        name: 'sections',
        message: 'A page built from sections, like the homepage?',
        default: false,
      },
      {
        type: 'confirm',
        name: 'document',
        message: 'MD documents with a renderable body? (No = YAML data)',
        default: false,
        when: (answers) => answers.sections !== true,
      },
      ...sectionedCollectionPrompts(plop),
    ],
    actions: (answers) =>
      answers.sections === true
        ? sectionedCollectionActions(plop, answers, root)
        : flatCollectionActions(plop, answers, root),
  })
}
