# officina

Gli strumenti dei progetti nati dai template del sistema (`vetrina`, poi `ecommerce` e `monorepo`), in un pacchetto solo: `@elia97/officina`. Ogni progetto li installa invece di portarne una copia, che alla prima modifica divergerebbe.

Il metodo dice come si lavora e sta nel plugin `metodo`; l'officina è dove stanno gli strumenti che CI, lefthook e Vercel eseguono.

## Uso in un progetto

```sh
pnpm add -D @elia97/officina
```

```json
{
  "scripts": {
    "check:comments": "officina check comments --strict",
    "check:language": "officina check language",
    "check:routes": "officina check routes",
    "check:roadmap": "officina check roadmap",
    "check:placeholders": "officina check placeholders",
    "perf:bundle": "officina check bundle",
    "check:links": "officina check links",
    "check:secrets": "officina check secrets",
    "smoke:prod": "officina check smoke",
    "analytics:verify": "officina check analytics",
    "lhci": "officina check lighthouse",
    "lhci:local": "officina check lighthouse --local",
    "gen": "officina gen",
    "gen:section": "officina gen section",
    "gen:page": "officina gen page",
    "gen:component": "officina gen component",
    "gen:collection": "officina gen collection",
    "gen:icons": "officina gen icons",
    "doctor": "officina doctor",
    "gate": "officina gate"
  }
}
```

`officina --help`, o `-h`, stampa i comandi ed esce 0; dopo un comando, come in `officina gate --help`, fa lo stesso e il comando non parte.

I gate leggono dalla cartella corrente, che deve essere la radice del repository. Opzioni comuni dei gate sui sorgenti: `--diff`, `--base <ref>`, `--head <ref>`, `--strict`, `--format text|github`.

`check language` vuole in italiano i commenti del codice e i Markdown di documentazione. Lascia fuori per intero ciò che non è documentazione del progetto: i dizionari di `src/i18n/strings/` e i Markdown sotto `src/content/`, che sono copy nelle lingue del sito; le fonti del cliente in `docs/sources/`; i `CHANGELOG.md`, generati in inglese. Un file YAML di `src/content/` invece è codice, e i suoi commenti si controllano come altrove.

`check routes` segue i rimandi dei Markdown del progetto: i percorsi fra apici inversi dentro `docs`, `src`, `scripts`, `test`, `e2e`, `public`, `drizzle`, `.claude` e `.github`; i rimandi a una sezione, nella forma `file.md` § Titolo; i link e le immagini con una destinazione relativa, anche a riferimento e verso una cartella; e due tipi di nomi senza cartella, i documenti in maiuscolo come `HOW_TO_USE.md`, cercati accanto a chi cita, alla radice e in `docs/`, e i file di configurazione che vetrina tiene alla radice, come `vercel.json`, più `drizzle.config.ts` dei progetti con un database. Un rimando vale se il file è nel repository: tracciato da git, oppure nuovo e non ignorato, perché il gate gira prima del commit. Un file ignorato, come quelli che nascono dalla build, è un rimando morto anche quando sul disco c'è, e così il gate locale dà lo stesso esito della CI. Lo è anche un link che esce dal repository, perché in CI la cartella sopra non c'è. Restano fuori gli altri nomi senza cartella, come `head.astro`, gli URL, le ancore, il codice negli span e nei blocchi recintati, un nome che fa da testo a un link, dove conta la destinazione, i link e i nomi dei Markdown di `src/content/`, che sono copy del sito, e i nomi citati in `docs/ROADMAP.md` e nei `CHANGELOG.md`, che raccontano documenti usciti o da scrivere. Un blocco rientrato di quattro spazi non si riconosce come codice: un esempio va in un blocco recintato.

**In un monorepo.** officina riconosce un monorepo da `pnpm-workspace.yaml`, quando il file elenca dei `packages:`: un progetto con un pacchetto solo lo ha per le impostazioni di pnpm, e per lui non cambia niente. I pacchetti sono le cartelle con un `package.json` che quei glob trovano, tolte le voci con `!`, la radice e `node_modules`. `check comments` guarda già ogni sorgente del repository. `check language` guarda ogni pacchetto come un progetto singolo: il codice delle sue `src/`, `scripts/` e `test/` e i file alla sua radice, con i dizionari, il contenuto, le fonti del cliente e i `CHANGELOG.md` lasciati fuori come sopra, relativi al pacchetto. `check routes` riconosce anche i percorsi che cominciano con la cartella di un pacchetto, come `apps/` o `packages/`, e li verifica dalla radice del repository; un percorso scritto in un Markdown dentro un pacchetto si cerca dalla radice del pacchetto, e se lì non c'è da quella del repository, e un nome senza cartella si cerca anche nel pacchetto di chi cita, nel suo `docs/` e alla radice di ogni pacchetto. Il contenuto e le fonti di un pacchetto restano fuori come quelli della radice, e un percorso abbreviato, con un glob o con un segmento `...` come `apps/api/.../http/routes.ts`, non nomina un file e non si verifica. L'intestazione dei due controlli dice in quanti pacchetti ha guardato. Le verifiche di build e di produzione guardano un'app Astro alla radice, e in un monorepo non si usano.

## Verifiche di build e di produzione

| Comando | Cosa guarda | Da dove prende le rotte |
|---|---|---|
| `check bundle` | il JavaScript e il CSS di `dist/client`, gzip, contro un budget per rotta; nel CSS, le media query in sintassi di intervallo | `src/pages`; sotto SSR, il manifest della build Vercel |
| `check links` | gli `<a href>` di `dist/client`: ogni link interno porta a qualcosa che la build serve, e nessuno a `#` | i file di `dist/client` e le rotte a richiesta del manifest della build Vercel |
| `check secrets [--canaries]` | i file di `dist/client`: nessuno contiene il valore o il canary di una chiave server e secret di `env.schema` | — |
| `check smoke [url]` | la produzione viva: pagine, pagine rese a richiesta, header di sicurezza, BotID, host canonico, barra finale | `src/pages`, più le rotte non HTML |
| `check analytics [GTM-…]` | il container GTM pubblico contro gli eventi del modulo di link-tracking del progetto (`analytics.linkTracking`) | — |
| `check lighthouse [url] [--local]` | Lighthouse CI sul `.lighthouserc.json` del progetto; con `url` misura un sito già servito, `--local` fa build, server statico e Chrome da sé | `src/pages` |
| `gen icons` | le icone del manifest, disegnate da `public/favicon.svg`, che è il suo ingresso obbligatorio | — |

Gli script di una pagina statica si leggono dal suo HTML, anche sotto una `base`, da un `assetsPrefix` o con una query. Una rotta renderizzata a richiesta non emette HTML. Con l'adapter Vercel, `check bundle` la legge dal manifest che Astro scrive in `.vercel/output/_functions` e la misura con gli stessi budget delle pagine statiche: gli script della rotta, le isole e gli script dei componenti che i chunk server della pagina nominano, e il runtime del framework quando c'è un'isola. Si contano anche gli script di modulo che Astro scrive nell'HTML invece di farne un chunk, quando dopo l'impacchettamento non importano niente e sono abbastanza piccoli: per una pagina statica i `<script type="module">` senza `src`, per una rotta renderizzata a richiesta le voci di `inlinedScripts` del manifest che i suoi chunk server nominano. Il loro gzip entra nello STATICO, e la colonna INLINE ne dice la parte. Restano fuori gli script `is:inline` classici, che Astro passa tale e quale e che il manifest non elenca. Due limiti: le isole raggiungibili solo attraverso un `import()` dinamico del server — un'isola dentro un contenuto MDX, per esempio — restano fuori, perché seguire quegli import attribuirebbe a ogni pagina il contenuto di tutto il sito; e un'isola si attribuisce per chunk, quindi una pagina eredita le isole dei componenti che condividono un chunk con quelli che usa. Il manifest è un formato interno di Astro, già cambiato una volta sotto i piedi del misuratore che c'era prima: quando non lo riconosce il check lo dice, e fallisce se non gli resta nessuna rotta da misurare; un'isola che non sa collegare al client è un fallimento, non una misura più bassa. Con un altro adapter, o con un manifest che non riconosce, le rotte SSR restano fuori, dichiarate: si misurano le pagine statiche, e il CSS come dice il paragrafo che segue.

Il CSS di una rotta è la somma dei fogli di `dist/client/_astro` che collega, ognuno contato una volta: per una pagina statica i `<link rel="stylesheet">` del suo HTML, anche sotto una `base`, da un `assetsPrefix` o con una query; per una rotta renderizzata a richiesta i fogli esterni che il manifest le assegna, e una rotta per cui il manifest non li dice è un fallimento. Il tetto è `bundle.cssMaxGzip`, e il rapporto ha una riga per ogni combinazione di fogli, perché le rotte che collegano gli stessi fogli pesano uguale. Non si contano il CSS dentro l'HTML, nei `<style>`, i link che non bloccano il rendering (`preload`, `prefetch`) e i fogli fuori da `_astro`, da `public/` o da un CDN. Un foglio citato che in `_astro` non c'è è un fallimento. Un foglio che nessuna rotta misurata collega si pesa da solo contro lo stesso tetto, e nel rapporto porta «da solo»: il CSS di un `import()` dinamico, quello dei componenti dentro un contenuto MDX reso a richiesta, che il manifest non assegna alla pagina, o tutti i fogli di una build le cui rotte non si leggono. Da solo pesa meno del vero, ma nessun foglio oltre il tetto passa in silenzio.

Il CSS costruito non deve contenere media query in sintassi di intervallo, come `@media (width>=40rem)`. Safari le legge solo dalla 16.4, e un Safari più vecchio ignora la regola intera: un sito scritto mobile-first si impagina come su un telefono. Le lascia Lightning CSS, che minifica il CSS della build, quando non sa per quali browser scrive: Astro 7 costruisce con `build.target: 'esnext'`, Vite 8 ne ricava `cssTarget`, e il minificatore non abbassa la sintassi e toglie anche i prefissi, come `-webkit-backdrop-filter`. Nessun browser recente mostra il difetto, e `astro dev` non minifica: si vede solo nel CSS costruito. `check bundle` legge i fogli di `dist/client/_astro` e i `<style>` dell'HTML delle pagine, dove Astro mette i fogli piccoli, e fallisce su ogni media query con un confronto nel preludio, `<`, `>` o `=`, i segni che soltanto la sintassi di intervallo usa; i commenti non contano, e il rapporto nomina il file e le query. Restano fuori le query di `@container`, i fogli fuori da `_astro`, i `<style>` delle pagine rese a richiesta, che nella build non hanno HTML, e i prefissi tolti, che il controllo non vede.

Il controllo non si spegne, e fallisce dalla versione che lo porta, senza un giro di avvisi: un progetto senza `cssTarget` ha già il difetto, e la correzione è una riga in `astro.config.mjs`, con i browser che il progetto sostiene. `min-width` e `max-width` sono la stessa query in ogni browser, quindi abbassare non costa niente.

```js
export default defineConfig({
  vite: { build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari15.4', 'ios15.4'] } },
})
```

`check links` legge gli `<a href>` di ogni HTML di `dist/client`, fuori dai commenti, dagli `<script>`, dagli `<style>` e dai valori degli attributi, dove Astro lascia `<` e `>` come sono. È interno un link relativo, uno che comincia con `/` o uno assoluto verso l'origine di `siteUrl`, e se ne confronta il percorso, senza query né ancora, con o senza barra finale; un link relativo si risolve come con `trailingSlash: 'never'`, che è quello dei template. Vale se porta a un file della build, pagina o altro file, o a una rotta che il manifest della build Vercel rende a richiesta, endpoint e `/` di lingua compresi, confrontata con il pattern che Astro scrive lì; senza manifest, o con un altro adapter, a una pagina `.astro` con `prerender = false`, e il rapporto lo dice. Che la pagina dietro una rotta a richiesta esista lo sa solo il server, e una rotta come `/[...slug]` accetta ogni percorso: il rapporto conta i link che passano così. `href="#"`, `href=""` e un `href` senza valore sono segnaposto, e falliscono come un link rotto. Il rapporto raggruppa per destinazione e nomina le pagine che la citano: un link rotto nel footer è un problema solo, non uno per pagina. Restano fuori, e il rapporto li conta, i link esterni, che chiederebbero la rete, `mailto:`, `tel:` e gli altri schemi, e l'id a cui punta un'ancora. Una `dist/client` senza HTML è un fallimento, perché il controllo non affermerebbe niente: un progetto che rende ogni pagina a richiesta lo spegne con `features.links: false`. Due limiti: con una `base` i link non si risolvono, e un redirect di `vercel.json` non è una pagina, quindi un link che ci porta passa per rotto, e si corregge puntando alla destinazione.

`check secrets` legge le chiavi di `env.schema` con `context: 'server'` e `access: 'secret'`, dal sorgente di `astro.config.mjs` come `doctor`, e le cerca in ogni file di `dist/client`: un import sbagliato basta a portare un segreto nel browser. Per ogni chiave cerca il valore che ha nell'ambiente, anche nelle forme in cui Astro lo scrive nel markup e negli script, e il suo canary, `officina-<CHIAVE>-canary`, che `--canaries` stampa come righe `CHIAVE=valore` da mettere nell'ambiente della build. `actions/ci` lo fa dopo `pnpm run ci`, così i test che `ci` lancia non vedono i canary e la build sì. Il canary si dà solo ai campi `envField.string` senza validazioni (`max`, `min`, `length`, `url`, `includes`, `startsWith`, `endsWith`), perché Astro valida ogni variabile sul suo tipo e su quelle, e un canary che non le rispetta fermerebbe la build: una chiave così, in CI, resta da verificare. Una chiave che compare in un file è un fallimento che nomina la chiave e il file. Una chiave senza valore né canary nell'ambiente, o con un valore di meno di 8 caratteri, che cercato darebbe falsi positivi, non si verifica: il rapporto la dice con un avviso, invece di contarla fra le verificate. Uno schema senza chiavi segrete non ha niente da verificare, e una `dist/client` vuota è un fallimento. Le chiavi si leggono dal sorgente, senza eseguirlo, quindi ognuna va scritta in `env.schema` di `astro.config.mjs` come `CHIAVE: envField.<tipo>({ context: '…', access: '…' })`, con `context` e `access` per esteso. Uno spread, un valore importato da un altro modulo, una chiave calcolata o opzioni prese da una variabile fermano il controllo con un errore che nomina la voce, anche con `--canaries`.

Per Lighthouse un sito SSR si misura con `check lighthouse <url>`, sulla produzione o su un'anteprima: al posto del server del progetto visita quell'indirizzo, ed è l'unico modo di avere numeri di produzione. `--local` serve i file statici della build, quindi su un sito renderizzato a richiesta si ferma e lo dice, invece di misurare dei 404. Un'anteprima Vercel con la Deployment Protection risponde con la pagina di accesso, e il check non la può misurare: serve la produzione o un'anteprima non protetta. La porta del server locale segue `LH_PORT` sia con `--listen` sia con `--port`.

Sotto WSL `check lighthouse` misura con un Chrome per Linux, con un indirizzo, senza argomenti e con `--local`: quello di `CHROME_PATH`, altrimenti il Chromium di Playwright o di Puppeteer più recente, altrimenti quello di sistema. Se non c'è si ferma e lo dice, senza aprire il Chrome di Windows. Quando la misura finisce, anche se fallisce o si interrompe con Ctrl-C, chiude i processi di Chrome e cancella i suoi profili, compresa la cartella `lighthouse.*` che chrome-launcher crea in `AppData\Local` di Windows. Fuori da WSL, come in CI, Chrome lo sceglie Lighthouse CI; `--local` lo cerca allo stesso modo ovunque.

Una pagina che il progetto esclude dall'indice si misura come le altre su prestazioni, accessibilità e buone pratiche, ma non sul SEO: il suo `noindex` boccia `is-crawlable` e porta la categoria sotto ogni soglia sensata, qualunque cosa contenga la pagina. officina la riconosce dall'HTML, non da `NOINDEX_PATHS`, quindi vale per qualunque progetto: dal `<meta name="robots">` della build che serve, `dist/client` o quella di `--local`, e con un URL dalla pagina scaricata, meta o header `X-Robots-Tag`. Per quelle pagine `categories:seo` e `is-crawlable` passano in una voce di `assertMatrix` che non le comprende, e l'elenco degli URL lo scrive accanto a ognuna. Un `.lighthouserc.json` con `preset`, `budgetsFile` o un suo `assertMatrix` non si divide, perché LHCI non li accetta accanto a `assertMatrix`: le asserzioni restano uguali per ogni URL, e una nota lo dice. Senza la build in `dist/client` il SEO resta asserito ovunque, con la sua nota. Un'anteprima `*.vercel.app` porta `X-Robots-Tag: noindex` su ogni pagina, quindi misurata per URL non ha nessuna asserzione sul SEO.

Lo smoke legge gli header di sicurezza sulla pagina a cui arriva la radice. Se `/` è un redirect sulla stessa origine — il 302 di lingua che Astro emette con `i18n.routing.redirectToDefaultLocale`, per esempio — li cerca sulla destinazione, perché il redirect non porta la CSP delle pagine renderizzate, e il nome del controllo dice dove li ha letti: `header content-security-policy su /it`. Un redirect verso un'altra origine, o senza `location`, è un fallimento. Anche l'attesa che l'alias di produzione punti al deployment nuovo conta un 3xx come una risposta.

**Prima del dominio.** Un sito può andare in produzione sull'indirizzo di Vercel prima che il DNS punti a Vercel, per esempio per formare sul sito vero chi lo gestirà. Finché il dominio di `siteUrl` non serve la produzione, `smoke.url` in `officina.config.ts` dice dove la serve: l'origine di produzione che Vercel dà al progetto, come `https://<progetto>.vercel.app`, senza percorso né query. Lo smoke senza argomenti prova quella al posto di `siteUrl`, che resta obbligatorio come host canonico, e l'intestazione dell'uscita lo ricorda; così fa anche il deploy, che lancia lo smoke senza indirizzo. Un indirizzo passato a mano vince su `smoke.url`. Su un indirizzo `*.vercel.app` il controllo del noindex si rovescia, anche quando l'indirizzo è `siteUrl`: la regola `has: host` di `vercel.json` mette `X-Robots-Tag: noindex` su ogni host di Vercel, quindi lì il noindex deve esserci, per tutti i motori, e un indirizzo di Vercel indicizzabile è il guasto. Vale anche per un indirizzo passato a mano, e un progetto il cui `vercel.json` non ha quella regola lì fallisce. Il controllo dell'host canonico si salta, come per ogni URL di base che non è `siteUrl`; e si salta, dicendolo, anche quando `siteUrl` stesso sta su `*.vercel.app`, come nei progetti che tengono lì l'host canonico finché il dominio non c'è: un `www.` davanti a un indirizzo di Vercel non esiste, il redirect arriva con il dominio. L'URL che stampa `vercel deploy` non si usa: è quello del singolo deployment, che la Standard Protection di Vercel protegge, e lo smoke riceverebbe 401 su ogni pagina, mentre il dominio di produzione resta pubblico. Con il dominio la voce esce, e lo smoke torna sull'apice.

Lo smoke visita anche le pagine rese a richiesta, quelle di `src/pages` con `export const prerender = false`. Ognuna risponde 200, oppure con un redirect sulla stessa origine, come una pagina protetta che rimanda all'accesso; un 200 è HTML e porta il meta `Content-Security-Policy` con la direttiva `script-src`, quello che il middleware dei template scrive nelle pagine rese a richiesta. Una pagina dinamica si visita col suo rappresentante di `routes.representatives`, altrimenti si salta dicendolo. Queste pagine non entrano nel controllo della barra finale né in Lighthouse. Un'anomalia fa fallire lo smoke. officina riconosce una pagina resa a richiesta dalla dichiarazione: con `output: 'server'`, una pagina senza `prerender = false` resta per tutti i gate una pagina prerenderizzata, e lo smoke la visita come le altre, senza cercarne la CSP.

Quando fallisce, lo smoke dice che la produzione è online e rotta, e consiglia di tornare indietro dalla dashboard di Vercel promuovendo l'ultimo deployment di produzione sano. Con `features.database` accesa aggiunge che lo schema non torna indietro: le migrazioni già applicate restano, e il deployment promosso regge solo se sono compatibili con il suo codice, la regola di «Migrazioni compatibili con la produzione» in § Action per i workflow.

Il motore è uguale per tutti; ciò che cambia da un progetto all'altro sta in un file solo, `officina.config.ts` nella radice:

```ts
import { type Budget, defineConfig, type SmokeCheck } from '@elia97/officina'
import { DEFAULT_CHECKS } from '@elia97/officina/smoke'

import { SITE } from './src/lib/site.ts'

const motion: Budget = { label: 'motion', matches: (route) => route === '/', maxGzip: 72 * 1024 }
const checkLanguageRedirect: SmokeCheck = async ({ get, baseUrl }) => []

export default defineConfig({
  siteUrl: SITE.url,
  icons: { background: SITE.themeColor.light },
  bundle: { budgets: [motion], cssMaxGzip: 14 * 1024 },
  smoke: { checks: [...DEFAULT_CHECKS, checkLanguageRedirect] },
  features: { analytics: 'required', roadmap: false, botId: 'required', links: 'required' },
  routes: { representatives: { '/blog/[slug]': '/blog/ciao-mondo' } },
})
```

La radice del pacchetto esporta `defineConfig` e i tipi; i pezzi del motore stanno nei sottopercorsi, così la radice resta la sola cosa che serve conoscere per configurarsi.

| Sottopercorso | Cosa esporta |
|---|---|
| `@elia97/officina/smoke` | `DEFAULT_CHECKS`, i sei controlli, `SECURITY_HEADERS`, `NON_HTML_ROUTES` |
| `@elia97/officina/bundle` | `CSS_BUDGET_GZIP` |
| `@elia97/officina/icons` | `ICON_SPECS` |

`siteUrl` serve a `check smoke` e `icons.background` a `gen icons`. I budget del progetto vengono prima del default di 20 KB, nell'ordine in cui sono scritti; `smoke.checks` sostituisce la lista del pacchetto, quindi chi ne toglie un controllo la ricompone da `DEFAULT_CHECKS`; `smoke.securityHeaders` e `smoke.nonHtmlRoutes` sostituiscono `SECURITY_HEADERS` e `NON_HTML_ROUTES`; `smoke.url` prende il posto di `siteUrl` come indirizzo da provare, finché il dominio non serve la produzione, come in «Prima del dominio».

`features` dice quali controlli il progetto pretende: `'required'` fa fallire il gate quando ciò che deve guardare non c'è, `false` lo spegne dicendolo. Per BotID è `features.botId`: con `false` lo smoke salta la challenge e lo scrive nell'uscita, anche dentro una lista di `smoke.checks` che la contiene. Una voce non dichiarata vale `'required'`, e `doctor` la segnala: un gate che esce 0 su un container GTM che non esiste non afferma niente. `routes.representatives` dà a ogni pattern dinamico di `src/pages` un percorso vero, e da lì smoke e Lighthouse guardano anche quelle pagine.

`routes.disabled` elenca i pattern dinamici che il progetto spegne per scelta, scritti come le chiavi di `routes.representatives`: le news tenute spente finché non ci sono articoli veri, con un `getStaticPaths` che non emette niente. Come per `features`, una pagina si spegne scrivendolo, non dimenticandola: un pattern dinamico che non emette niente senza essere dichiarato resta un fallimento di `check bundle`. Su un pattern spento `check bundle` non pretende pagine e lo elenca come spento, `doctor` non chiede il rappresentante e lo elenca fra le spente, smoke e Lighthouse non lo visitano, anche se il rappresentante c'è ancora, e lo scrivono nell'uscita: quando il progetto riaccende la pagina, qui basta togliere la voce. Il contrario è un fallimento di `check bundle`, perché dichiarazione e build non coincidono: una rotta emessa che soltanto un pattern spento spiega, o una pagina spenta che la build rende a richiesta, come una pagina senza `prerender` con `output: 'server'`. Si spegne solo una pagina prerenderizzata. `doctor` legge il sorgente, e una voce che lì non è una pagina dinamica prerenderizzata di `src/pages` è un suo errore: una pagina statica Astro la genera sempre, e un nome sbagliato non spegne niente. `check bundle` conosce solo le pagine `.astro`: una pagina Markdown di `src/pages`, o un `.html` di `public/`, che cade sotto un pattern spento passa per emessa da quello.

`features.generators` ha un valore in più delle altre, perché non tutti i siti in produzione nascono dallo scaffold: `'required'` è il comportamento di sempre; `false` spegne i generatori del pacchetto, e `doctor` smette di chiedere i punti di aggancio e gli ancoraggi invece di pretendere file che nessun codice di quel sito userebbe; `'project'` fa lo stesso ma lascia vivi i generatori che il progetto scrive in `officina.generators.mjs`, che a quel punto `doctor` pretende. Con `false` o `'project'`, `officina gen section|page|component|collection` si ferma dicendolo, mentre gli script `gen` e `gen:*` restano attesi in `package.json`: meglio un comando che spiega di uno script che manca. `gen icons` non c'entra con i generatori di codice e non cambia.

`images` dice dove stanno le foto dei contenuti: `'local'`, il default, oppure `'cloudinary'`. Non è un controllo da accendere o spegnere ma una descrizione del progetto, e il silenzio vale `'local'` senza che `doctor` lo segnali. Da lei dipendono il codice che scrivono `gen section` e `gen collection` per una sezione con la foto e i punti di aggancio che `doctor` chiede, come in § Generatori.

`features.database` e `features.auth` sono le due voci che il silenzio non accende, perché la maggior parte dei progetti un database non lo ha: seguono le dipendenze. `database` è accesa quando `package.json` dipende da `drizzle-orm`, `auth` quando dipende da `better-auth`, fra le `dependencies` o le `devDependencies`; senza la libreria la voce non si chiede e vale spenta. Dichiarata, vale la dichiarazione: `false` spegne la feature anche con la libreria, e `doctor` lo scrive nell'uscita; `'required'` la accende anche senza. `database.migrationUrlKey` è la variabile con cui girano le migrazioni, `DATABASE_URL_UNPOOLED` se non è dichiarata, e deve essere il nome di una variabile d'ambiente.

`placeholders` dice a `check placeholders` cosa guardare: `sources` sono i file da scandire, `contactEnvKeys` le variabili che `--env` pretende. Una lista dichiarata **sostituisce** quella del pacchetto, dizionari compresi: senza dichiarazione i sorgenti sono `src/lib/site.ts`, `src/lib/company.ts` e i dizionari di `src/i18n/strings`, quando la cartella esiste. Serve ai progetti che non nascono dallo scaffold: se partita IVA, recapiti e destinatario dei form stanno nel contenuto invece che in un modulo, i sorgenti del template non sono i suoi, e crearli per far passare il gate terrebbe gli stessi dati in due sedi. Un sorgente elencato che non esiste è un ritrovamento con il suo percorso, non un errore che ferma il comando.

Oltre ai sorgenti, il check guarda sempre il contenuto: ogni file `.yml`, `.yaml`, `.json`, `.md`, `.mdx` e `.mdoc` sotto `src/content/`, anche quando `sources` è dichiarato, perché è lì che `gen section` e `gen collection` scrivono una sezione nuova. La sezione nasce con `'<SECTION_TITLE>'`, `'<SECTION_BODY>'` e, se ha la foto, `'<IMAGE_ALT>'` con `'<PUBLIC_ID>'` su Cloudinary o `src: ../../assets/placeholder.jpg` in locale: finché uno di questi resta, il deploy si ferma nominando file e riga, invece di mandare online una foto rotta o quella grigia di prova. YAML e Markdown scrivono i valori senza apici, quindi in `src/content/` il check legge la riga intera e non solo le stringhe fra apici, e il riferimento ad `assets/placeholder.jpg` è un ritrovamento suo. Un progetto senza `src/content/` non vede niente di nuovo. Con il database acceso `--env` pretende anche `DATABASE_URL`, e con l'autenticazione `BETTER_AUTH_SECRET`, qualunque sia `contactEnvKeys`: la variabile delle migrazioni no, perché al deploy arriva da un segreto di GitHub.

Nel deploy `check placeholders` gira due volte sui file di Vercel. Con `--env .vercel/.env.production.local`, dopo `vercel pull`, distingue una chiave che su Vercel non esiste, una vuota e una che porta un segnaposto del template, tutte e tre errori, da una variabile **Secret**: `vercel pull` non ne scarica il valore e scrive al suo posto `[SENSITIVE]`, quindi il check lo dice con un avviso, che non ferma il deploy, invece di darla per verificata. Il segnaposto però diventa un problema se la build legge la variabile, per esempio una variabile di `astro:env` con `access: 'public'`, che Astro incorpora nel codice: con `--output .vercel/output`, dopo `vercel build`, il check cerca `[SENSITIVE]` nei file della build e ferma il deploy nominandoli. Una variabile che la build legge va tenuta Config su Vercel, o letta a runtime, e una Secret non diventa Config: si toglie e si riaggiunge.

Il file lo carica Node, che fuori da `node_modules` toglie i tipi da sé: niente `enum`, niente alias `@/`. Due file `officina.config.*` insieme sono un errore, come un file senza default export; il resto lo valida `loadConfig` a runtime, nominando il percorso della voce sbagliata — `bundle.cssMaxGzip: atteso un numero, ricevuto una stringa` — e una voce sconosciuta, perché `sitUrl` al posto di `siteUrl` non deve passare in silenzio.

`sharp` è una dipendenza facoltativa del progetto, non del pacchetto: serve solo a `gen icons`, che senza lo dice ed esce 1. Un ingresso che manca — il favicon, `.lighthouserc.json`, `src/pages`, la build in `dist/client` — è sempre una riga che nomina il file e dice a cosa serve, mai uno stack trace. `@biomejs/biome` invece è una peer dependency con l'intervallo che il preset regge, e `doctor` confronta la versione del progetto con quello.

## Preset di configurazione

Le regole che valgono per tutti i progetti stanno nel pacchetto; il progetto estende e tiene solo le proprie eccezioni.

```json
{
  "$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
  "extends": ["@elia97/officina/biome"]
}
```

```yaml
# lefthook.yml
extends:
  - node_modules/@elia97/officina/presets/lefthook.yml
```

In un monorepo il preset è `@elia97/officina/biome-monorepo`, che estende quello di base e ne tiene lo stile. Lascia fuori i file generati dentro ogni pacchetto, `dist`, `drizzle` e `routeTree.gen.ts`, divide gli import in pacchetti, alias (`#modules/…`, `@/…`) e percorsi, e tiene i confini dei moduli dell'API: un modulo si importa dalla sua porta, `#modules/<nome>`, mai da un file interno né risalendo con `../../`, e `apps/api/src/modules/shared/` non importa nessun modulo. Biome fonde gli oggetti di un `extends` ma sostituisce gli array: un progetto che vuole il gruppo del proprio scope, come `@<progetto>/**` fra i pacchetti e gli alias, riscrive in `biome.json` l'intero `groups`, e lo stesso vale per `files.includes`. Gli `overrides` invece si sommano a quelli del preset. Il preset di lefthook è lo stesso.

`$schema` punta allo schema che il pacchetto di Biome installa, che è sempre quello della CLI. L'URL di biomejs.dev porta invece la versione, che Dependabot non aggiorna quando alza `@biomejs/biome`, e da lì Biome segnala lo scarto a ogni esecuzione: `doctor` lo segnala come errore.

## Action per i workflow

I passi dei workflow stanno in `actions/` di questo repository, come composite action: girano dentro il job di chi le chiama, quindi il nome del check e l'`environment` restano del progetto. Il riferimento va fissato a un tag di versione o a uno SHA, mai a `@main`, e deve essere la stessa versione del pacchetto installato — `doctor` lo verifica.

| Action | Passi | Cosa resta nel workflow del progetto |
|---|---|---|
| `actions/ci` | checkout, node, il percorso della corsa, install, sulle PR il titolo, `astro sync`, con `migrate` le migrazioni del database della corsa, `pnpm run ci`, i canary di `check secrets`, build, `perf:bundle`, `check:links`, `check:secrets`; con `e2e: 'true'` anche Playwright; se la PR o il push toccano solo documenti, dopo l'install soltanto il titolo, `check:language`, `check:routes`, `check:roadmap` e `doctor`; sulla PR di release di release-please, né install né altro; in un monorepo, senza `astro sync`, i canary, `perf:bundle`, `check:links` e `check:secrets`; se il commit ha lo stato `gate` verde con il tree del checkout, niente `astro sync` né `pnpm run ci`, e con `migrate` `pnpm run test:integration` | trigger, permessi con `pull-requests: read` e `statuses: read`, il job `ci` con il suo `timeout-minutes`; con un database, il branch Neon della corsa, creato e cancellato intorno all'action, e lo script delle migrazioni e il suo indirizzo passati in `with:` |
| `actions/review` | `astro sync`, poi `fallow audit --brief` sul diff contro il merge-base | il job informativo, con un `if:` che lo salta sulla PR di release |
| `actions/deploy` | risoluzione del tag, stessa versione di officina, `check:placeholders`, `vercel pull`, con `migrate` le migrazioni, `build`, controllo della build, `deploy`, smoke con l'indirizzo del sito da `vercel pull`; espone `url` | trigger, `environment`, i tre segreti Vercel passati in `with:`, il job che controlla se i segreti ci sono; con un database, lo script delle migrazioni e il segreto `PRODUCTION_DATABASE_URL` passati in `with:` |
| `actions/lighthouse` | build equivalente alla produzione e `pnpm run lhci` | trigger, etichetta, `continue-on-error` |

```yaml
concurrency:
  group: deploy-production
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    environment:
      name: production
      url: ${{ steps.deploy.outputs.url }}
    steps:
      - uses: Elia97/officina/actions/deploy@vX.Y.Z
        id: deploy
        with:
          ref: ${{ inputs.ref }}
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
```

`astro sync` genera i tipi di `.astro/`, che fallow pretende e un checkout pulito non ha; se fallisce il passo lo segnala con un avviso e il job prosegue.

I tre segreti sono input obbligatori e l'action li mette nell'`env` dei soli tre passi che chiamano `vercel`, come `database-url` in quello delle migrazioni. Nell'`env` del job li vedrebbero anche `pnpm install` e gli script di installazione di ogni dipendenza, che girano codice di terzi con in mano un token di deploy o il database di produzione.

**L'indirizzo del sito nello smoke.** `officina.config.ts` calcola `siteUrl` nel processo dello smoke: un progetto che lo deriva da una variabile d'ambiente, come vetrina con `SITE_URL`, deve trovarla lì, altrimenti lo smoke parte dal segnaposto `https://example.com` e si rifiuta di girare, o confronta i canonical con quello. Il passo dello smoke legge da `.vercel/.env.production.local`, che `vercel pull` ha scritto, la sola chiave che l'input `site-url-env` nomina, `SITE_URL` se il progetto non dice altro, e la passa allo smoke. Il resto dell'ambiente no: il file porta `[SENSITIVE]` al posto dei valori Secret. Se il file non ha quella chiave lo smoke gira come prima, e un progetto con l'indirizzo scritto nel codice non cambia; se la chiave è una Secret il passo si ferma prima dello smoke, perché `[SENSITIVE]` non è un indirizzo. `site-url-env: ''` spegne la lettura. `smoke.url` e un indirizzo passato a mano restano l'indirizzo da provare: la variabile decide solo `siteUrl`.

**La build di produzione sa di esserlo.** Il passo `vercel build --prod` riceve `VERCEL_ENV: production`, come la build di `actions/lighthouse`: un sito può leggerla per fermare la build quando manca qualcosa che in produzione è obbligatorio, come il testo della privacy policy, e il deploy si ferma prima di pubblicare.

**Il deploy non rilancia `pnpm run ci`.** Il tag punta al codice di `main`, che il check `ci` ha provato sulla PR che l'ha portato: il ruleset la vuole aggiornata prima del merge. Il deploy tiene ciò che solo lui può provare: `check:placeholders` sul progetto, sull'ambiente di Vercel e sulla build, le migrazioni, `vercel build` e lo smoke della produzione.

**Il percorso veloce dei documenti.** Prima dell'install `actions/ci` lancia `officina scope`, che confronta l'`HEAD` del checkout con la base dell'evento: per una PR la sua base, mentre l'`HEAD` è il merge commit di GitHub; per un push il commit `before`. Se ogni file cambiato è un documento, cioè un `.md` alla radice, sotto `docs/`, sotto `.github/` o sotto `.claude/`, l'action lancia soltanto `check:language`, `check:routes`, `check:roadmap` e `doctor`, e salta il resto: `astro sync`, le migrazioni, `pnpm run ci`, la build, `perf:bundle`, `check:links`, `check:secrets` e gli e2e. `doctor` resta perché alcuni Markdown, come gli agenti in `.claude/agents/` o `docs/DECISIONS.md`, sono residui che vieta. Un'immagine o uno snippet in `docs/`, e `src/content/` anche quando è Markdown, fanno il percorso completo. Il job parte comunque, perché `ci` è un check obbligatorio e un `paths-ignore` sulla PR lo lascerebbe appeso. Nel dubbio il percorso è completo: un evento senza base, come il primo push di un branch, un diff che non riesce, nessun file cambiato, un file che non è un documento, che il log del passo nomina, o `officina scope` che fallisce, e allora il passo lo dice con un avviso. Il confronto è fra due alberi e scarica la sola base, senza la storia: il percorso veloce vuol dire che, fuori dai documenti, l'albero da provare è identico a quello della base, e una base andata avanti nel frattempo aggiunge file al diff e riporta il percorso completo. Uno spostamento conta come cancellazione più aggiunta, quindi un file di codice spostato in `docs/` non passa per documento. Su un push il percorso veloce non riprova il codice di `before`, come un `paths-ignore`.

**Il percorso della release.** La PR che release-please apre per una release cambia `CHANGELOG.md`, `.release-please-manifest.json` e la `version` di `package.json`. Il codice è quello di `main`, già provato sulla PR che l'ha portato, perché il ruleset vuole la PR aggiornata prima del merge: rifare il percorso completo costava da due a sei minuti a ogni merge su `main`, anche dopo una PR di soli documenti. Se ogni file cambiato è uno di quei tre, e `package.json`, letto come JSON alla base e all'`HEAD`, è identico tolto il campo `version`, `officina scope` scrive `release-only=true` e l'action non lancia altro, neanche l'install: il check `ci` è verde in pochi secondi, dopo il solo checkout e il Node del runner. Ogni altro caso è il percorso completo, e il log del passo dice perché: un file di codice, un documento diverso da `CHANGELOG.md`, che la release non porta, o un `package.json` che cambia altro oltre a `version`, compreso l'ordine delle chiavi. Lo stdout del comando ha due righe, `docs-only=…` e `release-only=…`.

La scelta viene prima dell'install, quindi l'action non può usare il pacchetto installato: lancia con `node` lo `src/checks/scope.ts` del proprio tag, che è lo stesso codice di `officina scope`. Node 24 toglie i tipi da solo, e la catena di quel file importa soltanto moduli di Node, cosa che un test verifica. Il `setup-node` di quel passo non chiede la cache di pnpm: la restituisce un secondo `setup-node`, subito prima dell'install, che sulla release non parte. Sulla stessa PR il job di `actions/review` non ha niente da guardare, versione e changelog, e il `ci.yml` del progetto lo salta con `if: ${{ !startsWith(github.head_ref, 'release-please--') }}`: release-please apre le sue PR da un branch che comincia così.

**Il percorso del gate.** Prima di una PR `officina gate` lancia in locale i passi di `pnpm run ci`, poi `audit:diff`, la build, `perf:bundle` e `check:links`, e da verde annota il tree che ha verificato; dopo il push `officina signoff` pubblica sul commit lo stato `gate` verde, se il tree del commit è quello annotato (§ signoff). Quando il percorso sarebbe completo, `officina scope` legge gli stati del commit dall'API con il token del job: la head per una PR, `after` per un push. Il percorso del gate si apre se ci sono, insieme, lo stato `gate` a `success` e il tree di quel commit uguale a quello del checkout, e, con `migrate`, lo script `test:integration` nel `package.json`. Allora l'action salta `astro sync` e `pnpm run ci`, che il gate ha già fatto sullo stesso codice, e tiene il resto. Le migrazioni, `pnpm run test:integration` con `TEST_DATABASE_URL`, i canary, `check:secrets` e gli e2e il gate non li lancia. La build, `perf:bundle` e `check:links` girano due volte: quella della CI è un'altra build, con i canary e il database della corsa. Su oguns `vitest run --coverage` pesava 8 degli 11 minuti della corsa. Il confronto dei tree conta perché su una PR il checkout è il merge commit: se la base è andata avanti dopo il gate, il codice da provare non è quello verificato, e la corsa è completa. Il tree del commit arriva da `git/commits` dell'API, senza scaricare niente. In ogni altro caso il percorso è completo, e la ragione lo dice nel log: nessuno stato, uno stato su un altro sha, un rebase o un commit fatto a mano dopo il gate, che cambiano il tree e quindi non hanno lo stato, l'API che non risponde o il job senza `statuses: read`, `migrate` senza `test:integration`. Lo stato può scriverlo chiunque abbia accesso in scrittura al repository: la CI si fida del gate di chi spinge come si fida del suo commit. Un `test:integration` tipico è `vitest run test/integration`, senza `--coverage`, perché le soglie della copertura valgono per la suite intera.

**Il titolo della PR.** Su un evento `pull_request` fuori dalla release, dopo l'install, `actions/ci` passa il titolo della PR a `pnpm exec commitlint`, con le stesse regole dei commit, e un titolo fuori regola fa fallire il check `ci`. È la forma del commit di squash, e release-please ne ricava la versione e il changelog. Prima lo controllava un workflow a sé, `pr-title.yml`, con una corsa a ogni push che contava un minuto di GitHub Actions per pochi secondi di lavoro: nell'organizzazione dei progetti erano 554 corse in venti giorni. Il titolo si legge dall'API con `gh pr view` e il token del job, non dal payload dell'evento, perché un rerun riusa il payload della prima corsa. Sulle PR di `dependabot[bot]` la prima lettera dell'oggetto arriva a commitlint in minuscolo: Dependabot scrive «Bump» con la maiuscola quando lo è il suo ultimo commit sul branch principale, non ha un'opzione per cambiarlo, e `subject-case` lo rifiuterebbe. Le altre regole valgono anche per lui, e il titolo degli altri autori arriva com'è. Corretto il titolo, basta `gh run rerun <run> --failed`, senza un push. La modifica del titolo non rilancia la CI da sola: `ci.yml` dovrebbe ascoltare `edited`, e allora una modifica del solo corpo darebbe un job saltato, che per un check obbligatorio vale verde e coprirebbe un rosso precedente. Per leggere la PR il workflow ha bisogno di `pull-requests: read` nei `permissions`: senza, su un repository privato, il passo fallisce e lo dice.

**Playwright e un mirror lento.** Con `e2e: 'true'` la cache tiene `~/.cache/ms-playwright`, cioè il binario di Chromium, ma le librerie di sistema `playwright install --with-deps` le scarica da apt a ogni corsa, dal mirror di Ubuntu del runner. Il 22/10 un mirror lento ha portato quel passo da 10 secondi a 759, con pause fino a 158 secondi fra un pacchetto e l'altro. Prima del passo l'action scrive `/etc/apt/apt.conf.d/99officina-timeouts`, con `Acquire::http::Timeout` e `Acquire::https::Timeout` a 30 secondi e `Acquire::Retries` a 5: un download che si ferma si interrompe e riparte, invece di aspettare. È un file e non una variabile d'ambiente perché Playwright lancia `apt-get` con `sudo`, che l'ambiente non lo passa. In una corsa normale non cambia niente.

Un mirror fermo, invece che lento, lo ferma solo un tetto, e il passo di una composite action non accetta `timeout-minutes`: il tetto va sul job `ci` del progetto, e senza vale quello di GitHub, 6 ore. Una corsa normale dura da uno a tre minuti, quella lenta del 22/10 quattordici: 20 minuti lasciano margine.

```yaml
jobs:
  ci:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: Elia97/officina/actions/ci@v<x.y.z>
```

**Il deploy lanciato a mano.** Con `workflow_dispatch` il workflow viene dal ramo scelto in «Use workflow from», e il pacchetto dal lockfile del tag che si deploya: le due metà possono avere due versioni di officina diverse, e un passo dell'action più nuova può chiamare un'opzione che gli script del tag non conoscono. `actions/deploy` confronta le due versioni subito dopo l'install, prima di ogni script del progetto e di `vercel pull`, e si ferma dicendole se non coincidono o se il tag non installa officina. Un tag più vecchio si deploya lanciando Deploy da quel tag: il suo `deploy.yml` dichiara l'action della sua versione, con i gate di allora. Perché si possa, l'environment `production` del progetto deve ammettere i tag fra i ref da cui si deploya.

**Il database di test.** Ogni corsa della CI migra un database suo: un branch Neon che il `ci.yml` del progetto crea prima di `actions/ci`, figlio di un branch vuoto, e cancella alla fine. Così due corse in parallelo, come la CI di una PR e quella di `main`, non vedono l'una le migrazioni dell'altra. Il genitore resta vuoto perché il migratore di drizzle-orm 0.45 applica una migrazione solo se è più recente dell'ultima applicata: ogni corsa le applica tutte, da zero, e nessuna si salta.

```yaml
      - name: Branch Neon della corsa
        id: neon
        env:
          NEON_API_KEY: ${{ secrets.NEON_API_KEY }}
        run: |
          [ -n "$NEON_API_KEY" ] || exit 0
          echo "enabled=true" >> "$GITHUB_OUTPUT"
          echo "expires=$(date -u -d '+2 hours' +%Y-%m-%dT%H:%M:%SZ)" >> "$GITHUB_OUTPUT"
      - uses: neondatabase/create-branch-action@v6
        id: branch
        if: steps.neon.outputs.enabled == 'true'
        with:
          project_id: ${{ vars.NEON_PROJECT_ID }}
          api_key: ${{ secrets.NEON_API_KEY }}
          parent_branch: test
          branch_name: ci-${{ github.run_id }}-${{ github.run_attempt }}
          expires_at: ${{ steps.neon.outputs.expires }}
      - uses: Elia97/officina/actions/ci@vX.Y.Z
        with:
          migrate: db:migrate
          database-url: ${{ steps.branch.outputs.db_url }}
      - uses: neondatabase/delete-branch-action@v3
        if: always() && steps.branch.outputs.branch_id != ''
        with:
          project_id: ${{ vars.NEON_PROJECT_ID }}
          branch: ${{ steps.branch.outputs.branch_id }}
          api_key: ${{ secrets.NEON_API_KEY }}
```

Il genitore, `test` nell'esempio, è il branch di test di prima. Si svuota una volta con `DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;`, e da lì nessuno lo migra. Il primo passo legge la chiave dal proprio `env`, non da quello del job, dove la vedrebbero anche le dipendenze. `expires_at` cancella il branch anche quando il passo finale non arriva. La chiave dell'API di Neon crea e cancella i branch del progetto, quindi va limitata al progetto dove Neon lo permette, e non va data a Dependabot, che la passerebbe al codice di ogni aggiornamento. `doctor` fallisce quando `ci.yml` passa ancora un branch condiviso, `TEST_DATABASE_URL`.

Prima di `pnpm run ci` l'action lancia `officina migrate --script <migrate>`, che legge `database.migrationUrlKey` da `officina.config.ts` e dà l'indirizzo allo script sotto quella chiave, e solo sotto quella. `pnpm run ci` lo riceve come `TEST_DATABASE_URL`, per i test di integrazione. La build e `check:secrets` lo ricevono come `DATABASE_URL`, al posto del canary: una pagina prerenderizzata dal database lo legge davvero, e `check secrets` cerca il valore che la build ha ricevuto. Gli altri passi non lo vedono, e senza `database-url` i comandi ricevono l'ambiente del job com'è. Le PR di Dependabot e quelle da un fork non ricevono `NEON_API_KEY`: il branch non nasce, `database-url` arriva vuoto, e con `migrate` l'action non migra, lo dice con un `::notice::` e prosegue. I test di integrazione si saltano da soli, e la build riceve il canary, quindi una pagina prerenderizzata dal database non ha un database da leggere, e la build si ferma.

**In un monorepo** `actions/ci` lo riconosce dopo l'install, come i controlli dei sorgenti: con `pnpm ls -r`, i pacchetti sono le cartelle con un `package.json` che i glob di `packages:` trovano. Lì fa l'install, il titolo della PR, le migrazioni, `pnpm run ci`, `pnpm run build` e, con `e2e: 'true'`, gli scenari; salta `astro sync` dalla radice, i canary di `check secrets`, `perf:bundle`, `check:links` e `check:secrets`, che guardano un'app Astro alla radice e arriveranno con il deploy del monorepo, e un `::notice::` nel log lo dice. I percorsi dei documenti, della release e del gate restano gli stessi. `actions/review` nel monorepo salta `astro sync`.

Il database della corsa, in un monorepo, è Postgres come service container del job, accanto agli altri servizi che i test usano. Ogni job ha il suo container, quindi due corse in parallelo non si vedono e non serve un branch da creare e cancellare. L'indirizzo è scritto nel workflow e non è un segreto, e arriva anche alle PR di Dependabot e a quelle da un fork, che con Neon restavano senza database. `db:migrate` della radice passa allo script del pacchetto che tiene lo schema, e `officina migrate` gli dà l'indirizzo sotto `database.migrationUrlKey`, `DATABASE_URL_UNPOOLED` se il progetto non dice altro: il `drizzle.config.ts` del pacchetto lo legge da lì.

```yaml
jobs:
  ci:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: ci
          POSTGRES_PASSWORD: ci
          POSTGRES_DB: ci
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 3s
          --health-retries 10
    steps:
      - uses: Elia97/officina/actions/ci@vX.Y.Z
        with:
          migrate: db:migrate
          database-url: postgres://ci:ci@localhost:5432/ci
```

```json
{
  "scripts": {
    "db:migrate": "pnpm --filter @<progetto>/api db:migrate"
  }
}
```

Il controllo di salute fa partire i passi solo quando Postgres accetta connessioni: senza, le migrazioni possono arrivare prima del database e fallire.

**Le migrazioni al deploy.** Con un database, anche `actions/deploy` riceve lo script delle migrazioni, con l'indirizzo di produzione:

```yaml
      - uses: Elia97/officina/actions/deploy@vX.Y.Z
        with:
          migrate: db:migrate
          database-url: ${{ secrets.PRODUCTION_DATABASE_URL }}
```

Dopo `vercel pull` e `check:placeholders --env`, subito prima di `vercel build`, l'action lancia `officina migrate --production --script <migrate>`, che dà l'indirizzo allo script sotto `database.migrationUrlKey`, e solo sotto quella. `PRODUCTION_DATABASE_URL` è un segreto dell'environment `production` del repository, che il job di deploy dichiara: lo leggono solo i job di quell'environment, e solo dai ref che le sue regole ammettono, da restringere a `main` e ai tag di release, perché senza regole lo legge un job su qualunque branch. È l'indirizzo diretto al database, senza pooler, come `DATABASE_URL_UNPOOLED` su Neon. Senza `database-url` il passo delle migrazioni si ferma, e il deploy con lui. `doctor` fallisce anche quando il deploy riceve `TEST_DATABASE_URL`, o la CI `PRODUCTION_DATABASE_URL`: le migrazioni andrebbero sul database sbagliato, uscendo 0. Il runner maschera il segreto intero, ma non la password da sola: il comando registra con `::add-mask::` l'indirizzo e la sua password, com'è e decodificata, su stdout e su stderr, e lancia lo script quando le maschere sono scritte.

**Il segreto delle migrazioni.** Su Vercel la chiave delle migrazioni non serve, e se l'applicazione la usa a runtime può restare Secret. Una risorsa del Marketplace impostata su «Production only», che protegge le sue credenziali come Secret, non ferma più le migrazioni. Rende però Secret anche `DATABASE_URL`, e una build che legge il database la riceve come `[SENSITIVE]` e si ferma, a migrazioni già applicate. Il prezzo è un secondo posto da tenere allineato: quando cambia l'indirizzo, che sia la password, l'host o il database, il segreto va aggiornato anche su GitHub. Con una password vecchia il deploy si ferma al passo delle migrazioni. Se invece il database vecchio risponde ancora, le migrazioni vanno lì, e il deploy non se ne accorge.

**Migrazioni compatibili con la produzione.** Le migrazioni si applicano prima della build: se poi la build o il deploy falliscono, la produzione resta sul codice di prima con lo schema nuovo, e lo schema non torna indietro né promuovendo il deployment precedente, quando fallisce lo smoke, né deployando un tag più vecchio. Ogni migrazione deve quindi reggere il codice in produzione, e additiva non basta: lo rompono, senza togliere niente, un `NOT NULL` senza default, un `UNIQUE`, un `CHECK` o una chiave esterna nuovi su dati che quel codice scrive, come un cambio di tipo o un vincolo più stretto. Ciò che toglie arriva dopo: una colonna si toglie quando nessun deployment che si potrebbe promuovere la legge più, e una rinomina passa da una colonna nuova, che il codice scrive insieme alla vecchia, prima di togliere la vecchia in una release successiva.

**Un tempo massimo.** Il passo delle migrazioni non ne ha uno, e il passo di una composite action non accetta `timeout-minutes`. Una migrazione che aspetta un lock blocca, finché non lo ottiene, le query di produzione su quella tabella: le migrazioni del progetto chiedono un `lock_timeout`, con `SET lock_timeout` di Postgres in testa al file, e il job di deploy un `timeout-minutes`, come nell'esempio del deploy.

Quello che si scarica al volo è fissato a una versione esatta, in un posto solo: la CLI di Vercel in `actions/deploy/action.yml`, `@lhci/cli` in `src/checks/lighthouse.ts`, `serve` in `src/sh/lhci-local.sh`. Che i primi due siano esatti, uguali ovunque e non indietro di una major su npm lo guarda ogni lunedì `.github/workflows/vercel-cli.yml`, con `officina check vercel-cli`.

Perché le action non restino ferme per sempre, Dependabot di questo repository copre l'ecosistema `github-actions` anche dentro `/actions/*`, dove le action di terze parti sono fissate allo SHA intero con la versione nel commento.

## gate

`officina gate` lancia i controlli completi di un progetto prima di una PR, e stampa poco: è fatto per chi li legge da una conversazione con un agente. I passi sono i pezzi dello script `ci` di `package.json`, divisi sugli `&&`, poi `audit:diff`, `build`, `perf:bundle` e `check:links`, ciascuno se il progetto lo ha: in un monorepo, dove la radice non ha gli ultimi due, il gate finisce con la build. Se `ci` contiene altra sintassi di shell (`||`, `|`, `;`, `&`, `` ` ``, `$(`), dividerlo ne cambierebbe il significato, e si lancia intero come un passo solo. Un pezzo come `biome ci .` gira con i binari del progetto davanti al `PATH`, come farebbe `pnpm run`. Il comando non ha argomenti: con uno qualsiasi stampa l'uso ed esce 2, senza lanciare niente.

```
officina gate — 14 passi: i 10 di ci, audit:diff, build, perf:bundle, check:links

  ✓ biome ci --error-on-warnings .      1,4 s
  ✓ typecheck                          12,1 s
  ✗ check:deadcode                      1,0 s

  ✗ 2 exports (0.14s)
  ...

  Fermo su check:deadcode: 11 passi non lanciati.
  Log completo: node_modules/.cache/officina/gate/03-check_deadcode.log
```

`check:secrets` resta alla CI. In locale i canary non ci sono, e il controllo non legge i `.env`: uscirebbe verde con i soli avvisi, senza aver verificato niente, e nel gate sarebbe un ✓ che non dice niente. Dare i canary alla build locale prenderebbe il posto dei valori del `.env`, database compreso.

Un passo verde è una riga, con la durata. Al primo rosso il comando si ferma ed esce con il codice di quel passo; dell'output stampa al massimo 60 righe, senza colori, senza la riga `$ comando` e la riga `ELIFECYCLE` di pnpm, senza righe vuote ripetute. L'output intero di ogni passo, senza colori, sta in `node_modules/.cache/officina/gate/`, che si svuota a ogni corsa. In un terminale il passo in corso si vede su una riga che si aggiorna; fuori da un terminale escono solo le righe finali.

Da verde il gate annota in `node_modules/.cache/officina/gate-tree` il tree dell'albero di lavoro, con i file non tracciati e senza quelli ignorati, cioè quello che avrebbe un commit di tutto: lo calcola su una copia dell'indice, quindi niente finisce in stage. Lo calcola prima e dopo i passi, e se nel frattempo è cambiato non annota niente. Non annota nemmeno con un file segnato `assume-unchanged` o `skip-worktree`, che `git add` non rilegge dall'albero di lavoro, né rappresenta i file ignorati come `.env`, che il gate in locale vede e la CI no. La riga sotto «Verde in» dice il tree annotato, o perché manca. Un rosso lascia l'annotazione di un verde precedente, che resta vera per il suo tree.

## signoff

`officina signoff [ref]`, con `HEAD` se il ref manca, pubblica sul commit lo stato `gate` a `success`, che apre il percorso del gate di `actions/ci`. Lo pubblica solo se il tree del commit è quello che l'ultimo gate verde ha annotato; altrimenti esce 1 e dice perché: nessun gate annotato in questo checkout, un ref che non è un commit, un tree diverso, con i due tree nominati, o GitHub che rifiuta lo stato. Lo stato va scritto dopo il push, perché GitHub lo accetta solo su un commit che conosce, e prima che giri il passo di `officina scope`: su un push che aggiorna una PR aperta la CI parte subito, e uno stato arrivato tardi lascia solo la corsa completa. Usa `gh api` con le credenziali di `gh`, e il repository del remote nella cartella corrente, che è la radice del progetto, come per `gate`.

## doctor

`officina doctor` dice, in qualunque repository, cosa manca perché il progetto prenda tutto da fuori: i punti di aggancio dei generatori, gli ancoraggi delle pagine a sezioni e dei dizionari, gli script, le dipendenze e gli strumenti di `package.json`, i residui di ciò che è uscito (copia del metodo, script, documenti commerciali), i preset, i workflow di GitHub e Dependabot, `officina.config.ts` e, con un database o l'autenticazione, ciò che li rende sicuri. Sta dentro `ci`, quindi un progetto allineato non torna indietro senza che il gate lo dica.

**In un monorepo**, riconosciuto come per i controlli dei sorgenti da un `pnpm-workspace.yaml` che elenca dei `packages:`, `doctor` chiede ciò che lì ha un controllo. I generatori sono spenti, e l'uscita lo dice: scrivono in un sito Astro con un pacchetto solo, e `officina gen` e `gen icons` si fermano prima di scrivere alla radice del workspace. Alla radice servono soltanto `check:comments`, `check:language`, `check:routes`, `check:roadmap` e `doctor`, con `ci` che li lancia; le verifiche di build, di produzione e dei generatori arriveranno con il deploy del monorepo. Dei workflow conta `ci.yml`, con `actions/ci` e `actions/review` alla versione del pacchetto, e non `deploy.yml` né `lighthouse.yml`; il resto della sezione è uguale. `officina.config.ts` è facoltativo, senza `siteUrl` né `icons`, e fra le `features` chiede soltanto `roadmap`. `features.database` e `features.auth` seguono le dipendenze di tutti i pacchetti del workspace: con il database servono `db:generate` e `db:migrate` alla radice, `drizzle.config.ts` in ogni pacchetto che dipende da `drizzle-orm` e gli input `migrate` e `database-url` di `actions/ci`, ma non le chiavi di `env.schema`, perché database e autenticazione stanno nell'API, che valida le sue variabili nel codice. Il preset di Biome è `@elia97/officina/biome-monorepo`.

Di `.github/dependabot.yml` guarda la **forma**, non la presenza delle chiavi: lo legge come YAML e pretende che le chiavi del gruppo stiano sul gruppo — Dependabot rifiuta l'intero file se `commit-message` o `open-pull-requests-limit` stanno su una voce che dichiara `multi-ecosystem-group` — e che ogni ecosistema del gruppo abbia una seconda voce per il resto. Senza quella, `patterns` restringe l'intera voce e tutto il resto smette di aggiornarsi senza che niente diventi rosso. Le action le cerca con il nome che dà loro Dependabot, quello del repository senza la sottocartella: `Elia97/officina`. `Elia97/officina/*` non corrisponde a nessuna dipendenza, in `patterns` come in `ignore` o in `exclude-patterns`, e `doctor` lo segnala ovunque compaia.

Del gruppo guarda anche come si muove insieme al resto, nella forma che il `.github/dependabot.yml` di vetrina ha da Elia97/vetrina#212:

- **Biome nel gruppo**: la voce npm del gruppo prende anche `@biomejs/biome`, e ne ignora le major, perché il preset di officina nomina regole che una minor di Biome può rinominare e regge Biome fino alla 3 esclusa. Fuori dal gruppo, un Biome che officina deve seguire arriva in una PR sua, e la PR resta rossa finché non arriva anche officina;
- **un `ignore` nel resto**: la voce del resto di ogni ecosistema ignora ciò che il gruppo copre — `@elia97/officina` e `@biomejs/biome` per npm, `Elia97/officina` per `github-actions` — con un `ignore` che ha soltanto `dependency-name`. Con `update-types`, o senza `ignore`, la stessa dipendenza la alzano due voci, in due PR;
- **lo stesso cooldown**: `@elia97/officina` nella voce npm del gruppo e `Elia97/officina` nella voce `github-actions` del gruppo aspettano gli stessi giorni, sulle minor e sulle patch. Ogni voce ha il suo cooldown anche dentro il gruppo, e i giorni si contano come in dependabot-core: senza la chiave `cooldown` sono 3; in `exclude`, o fuori da un `include` non vuoto, sono 0; altrimenti `semver-minor-days` e `semver-patch-days`, se positivi, poi `default-days`, poi 3. Con giorni diversi la PR del gruppo porta per qualche giorno il pacchetto nuovo e le action vecchie, e il controllo sulla stessa versione la boccia. La forma più semplice è quella di vetrina: tutti e due in `exclude`, quindi a 0 giorni. La PR del gruppo arriva subito, ma nelle prime 24 ore dalla pubblicazione di officina la CI la rifiuta: pnpm 11 non installa una versione pubblicata da meno di un giorno (`minimumReleaseAge`, che senza configurazione vale 1440 minuti), e `pnpm install --frozen-lockfile` si ferma con `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` sulla voce di officina. Il lockfile di Dependabot è giusto: passate le 24 ore, basta rilanciare i job falliti. Le 24 ore valgono anche per officina, senza `minimumReleaseAgeExclude`, perché difendono da una release pubblicata con un account npm compromesso, e officina gira nei workflow di ogni progetto. Un cooldown di un giorno non le assorbirebbe: nella voce npm del gruppo varrebbe anche per Biome, che ne aspetta 7, e l'`exclude` è l'unico modo di dare a officina meno giorni di Biome.

Nella 0.19 queste tre mancanze sono avvisi, dalla versione successiva errori.

Le prime due sezioni rispondono a due domande diverse. I punti di aggancio sono l'elenco di `src/lib/contract.ts`, e chiedono che una cosa esista: i moduli che il codice generato importa, le cartelle in cui i generatori scrivono, `class-variance-authority` fra le dipendenze, lo script `check` che il post-gen lancia. Quelli delle foto seguono `images`: con le foto locali `imageSchema` in `src/lib/schemas/common.ts` e `src/assets/placeholder.jpg`, con Cloudinary `photoSchema` nello stesso file e `src/components/ui/photo.astro`. Ogni progetto si vede chiedere solo i due della sua fonte. Con `@elia97/pannello` fra le dipendenze la fonte è il pannello, e al posto di quei due servono `src/components/ui/panel-image.astro` e i due registri, `src/lib/panel/pages.ts` con `definePanelPages` e `src/lib/panel/collections.ts` con `definePanelCollections`; sono errori da subito, perché nessun sito aveva il pannello prima della versione che li chiede. Gli ancoraggi guardano dentro quei file, e chiedono che abbiano ancora la forma su cui l'iniezione conta:

- per ogni collection a sezioni registrata in `src/content.config.ts` — riconosciuta dall'import di `<nome>CollectionSchema` da `@/lib/schemas/<nome>`, non dai marcatori, che sono proprio ciò che può sparire — la funzione `<nome>CollectionSchema`, la sua `z.discriminatedUnion` sopra un array letterale, il parametro non destrutturato che una sezione con immagine riceve, il `return { … }` di primo livello di `get<Nome>Sections`, e una sola pagina sotto `src/pages/` che porti `{/* @gen:<nome>-sections */}` e, su quella, `// @gen:<nome>-imports`;
- per ogni dizionario di `src/i18n/strings/`, il suo `export const <lingua> = { … } as const`;
- con il pannello, per ogni registro che c'è, `export const pages` o `export const collections` inizializzato con `definePanelPages(…)` o `definePanelCollections(…)` su un oggetto letterale.

Sono gli stessi controlli del pre-volo dei generatori, non una copia: `doctor` chiama `assertSectionAnchors` e `assertDictionaries`, che vivono in `src/gen/` insieme all'iniezione. Al pre-volo resta ciò che dipende dal nome di quello che sta per nascere — la sezione già nell'unione, l'identificatore già preso nel barrel o nel frontmatter, la chiave già nel dizionario, il file che esiste già — e che quindi si può chiedere solo al lancio del generatore.

Le altre sezioni misurano che il progetto e il pacchetto si muovano insieme:

- **stessa versione**: il riferimento delle action nei workflow — `@v<x.y.z>`, oppure uno SHA con `# v<x.y.z>` nel commento — deve essere la versione del pacchetto installato. Un progetto col pacchetto alla 0.8 e le action alla 0.6 non è un progetto allineato;
- **una PR sola**: il `.github/dependabot.yml` del progetto deve avere un gruppo `multi-ecosystem-groups` che prende `@elia97/officina` e `@biomejs/biome` da npm e `Elia97/officina` da `github-actions`, voci del resto che ignorano ciò che il gruppo prende, e lo stesso cooldown per pacchetto e action. Senza, Dependabot ne apre due e il controllo qui sopra le boccia entrambe;
- **un tetto alla CI**: il job di `ci.yml` che usa `actions/ci` deve avere un `timeout-minutes`, per la ragione detta in «Playwright e un mirror lento». Nella 0.16 la mancanza è un avviso, dalla versione successiva un errore;
- **il titolo della PR**: il job di `ci.yml` che usa `actions/ci` deve poter leggere la PR, con `pull-requests: read` nei `permissions` del job o, se il job non ne dichiara, del workflow; `read-all`, `write-all` e `write` valgono. È un errore da subito, perché senza il permesso il passo del titolo fallisce comunque. Sono avvisi invece un `pr-title.yml` rimasto, che ripete il controllo a ogni push, e un job di `actions/review` senza un `if:` che nomini `release-please--`;
- **lo stato del gate**: il job di `ci.yml` che usa `actions/ci` deve poter leggere gli stati del commit, con `statuses: read` come sopra. Senza, la CI non vede lo stato `gate` e fa sempre il percorso completo: è un avviso;
- **Dependabot una volta al mese fuori dal gruppo**: una voce senza `multi-ecosystem-group` con `interval` `daily` o `weekly` è un avviso. Ogni PR di Dependabot fa una corsa intera della CI, e il gruppo di officina resta settimanale perché porta le correzioni del pacchetto;
- **i controlli che il ruleset chiede**: ogni contesto di `required_status_checks` attivo su `main` deve corrispondere a un job di `.github/workflows/`, contato con il suo `name:` o, se manca, con la chiave; un job con `strategy.matrix` vale anche come `nome (…)`, uno che chiama un workflow riutilizzabile come `nome / …`, e un'espressione `${{ }}` nel nome vale per qualunque testo. Un contesto che nessun job riporta lascia ogni PR ferma su «Expected — Waiting for status»: è un avviso. I contesti legati a un'altra app, come Vercel, non si contano. Le regole le legge `gh api repos/{owner}/{repo}/rules/branches/main`, con le credenziali di `gh`: senza `gh`, senza credenziali o senza remote il confronto si salta, e una nota sotto la sezione dice perché. In CI `actions/ci` non dà il token a `pnpm run ci`, che fa girare il codice del progetto e le sue dipendenze, quindi lì il confronto si salta sempre e resta al gate in locale;
- **gli strumenti che preset e action danno per scontati**: `@biomejs/biome`, `lefthook`, `@commitlint/cli`, `@commitlint/config-conventional` e `fallow` fra le `devDependencies`, con la versione di Biome dentro l'intervallo che il preset dichiara di reggere.

Con `features.database` o `features.auth` accese c'è una sezione in più, «database e autenticazione», che chiede ciò che rende sicuro un progetto con dati e utenti. Con il database: gli script `db:generate` e `db:migrate`, `drizzle.config.ts`, gli input `migrate` e `database-url` di `actions/ci` in `ci.yml` e di `actions/deploy` in `deploy.yml`. Per ogni feature accesa, la sua chiave in `env.schema`, `DATABASE_URL` o `BETTER_AUTH_SECRET`, con `context: 'server'` e `access: 'secret'`: una variabile pubblica Astro la scrive nel codice della build. Lo schema si legge dal sorgente di `astro.config.mjs`, senza eseguirlo, quindi una chiave conta se è scritta lì con `context` e `access` per esteso. Una voce dello schema che non si legge così, come uno spread o un valore importato, è un errore che la nomina, al posto delle chiavi che potrebbe contenere.

`package.json`, `.claude/settings.json`, `biome.json` e `.mcp.json` si leggono come JSON, non cercandoci dentro delle stringhe: `"hooks"` in un valore qualunque non è un blocco `hooks`. Nei workflow i riferimenti alle action si cercano nel testo, perché la versione di uno SHA sta nel commento, e una riga commentata non soddisfa nessun controllo; gli input che un passo dà a un'action si leggono come YAML.

**Dalla 0.20, nei progetti esistenti.** La PR di Dependabot che porta la 0.20 è rossa finché `ci.yml` non dà `pull-requests: read`. Nella stessa PR, o subito dopo: aggiungere il permesso, togliere `.github/workflows/pr-title.yml`, mettere sul job di fallow `if: ${{ !startsWith(github.head_ref, 'release-please--') }}` e portare a `monthly` le voci di `.github/dependabot.yml` fuori dal gruppo. `doctor` nomina ciascuna delle quattro.

Il quinto passo sta nel ruleset di `main` e non nei file: `doctor` lo vede dalla 0.22, con le credenziali di `gh`, come avviso sui controlli che il ruleset chiede. Nei progetti nati prima di Elia97/vetrina#256 il ruleset chiede due controlli, `ci` e «Validate PR title»: senza `pr-title.yml` il secondo non lo riporta più nessun workflow, e ogni PR resta ferma su «Expected — Waiting for status», a cominciare da quella della migrazione. Prima di unirla, dalla radice del progetto, si toglie «Validate PR title» e resta `ci`:

```sh
id=$(gh api 'repos/{owner}/{repo}/rulesets' --jq '[.[] | select(.name == "main") | .id] | first')
gh api "repos/{owner}/{repo}/rulesets/$id" \
  --jq '{rules: [.rules[] | if .type == "required_status_checks" then .parameters.required_status_checks |= map(select(.context != "Validate PR title")) else . end]}' \
  | gh api -X PUT "repos/{owner}/{repo}/rulesets/$id" --input -
```

**Dalla 0.21, nei progetti esistenti.** Il percorso del gate vuole `statuses: read` nei `permissions` del job `ci` e, nei progetti con `migrate`, lo script `test:integration` con i soli test sul database. Senza l'uno o l'altro la CI resta com'era, e la ragione sta nel log del passo «Percorso della corsa».

**Un requisito nuovo nasce come avviso.** Quando `doctor` impara a chiedere una cosa nuova, la mancanza è un `warning` nella versione che la introduce e diventa un `error` dalla successiva. `doctor` gira dentro `pnpm run ci` senza `--strict`, quindi la PR di Dependabot che porta la versione nuova passa, e il progetto ha una versione di tempo per adeguarsi. L'avviso serve a far passare quella PR, e dove non può passare comunque il requisito nasce come errore: con il filtro `Elia97/officina/*` l'aggiornamento arriva diviso in due PR, e nessuna delle due passa il controllo sulla stessa versione.

## Sviluppo

```sh
pnpm install
pnpm test        # vitest; i test che leggono dal disco girano in test/fixture-project/
pnpm typecheck
pnpm build       # tsc → dist/, l'unica cosa che viene pubblicata
pnpm test:pack   # pnpm pack, poi il tarball installato in un progetto vuoto
```

`ci`, `build` e `test:pack` girano anche in `.github/workflows/ci.yml`, su ogni pull request e su ogni push a `main`.

I sorgenti sono TypeScript, ma il pacchetto pubblica JavaScript: Node toglie i tipi al volo solo fuori da `node_modules`. I test con `--diff` hanno bisogno di almeno un commit su `main`.

## Pubblicare

**Finché officina cambia spesso, una release quando una modifica è pronta.** I progetti la ricevono a mano, perché la PR del gruppo `officina` di Dependabot non passa `doctor`: aspettare la settimana rimanderebbe soltanto la correzione che un progetto aspetta.

**Poi una release a settimana**, salvo una rottura che ferma un progetto. Il passaggio si decide, non scatta da solo. Le correzioni si accumuleranno su `main` per uscire insieme: ogni release è un aggiornamento da portare in ogni progetto e nel template, e il gruppo `officina` di Dependabot lo propone una volta a settimana. Rilasciare più spesso non lo fa arrivare prima, moltiplica soltanto le PR da seguire.

```sh
git switch -c chore/release-X.Y.Z
npm pkg set version=X.Y.Z
git diff                                  # una riga sola: "version" in package.json
git commit -am "chore(release): X.Y.Z"
git push -u origin chore/release-X.Y.Z
gh pr create --title "chore(release): X.Y.Z" --body ""
gh pr checks --watch                      # la CI verde, che il ruleset di main chiede
gh pr merge --squash --delete-branch && git switch main && git pull
git tag -a vX.Y.Z -m "vX.Y.Z"             # sul commit unito, non su quello del branch
git push origin vX.Y.Z
```

Anche la versione passa da una PR: il ruleset di `main` rifiuta il push diretto, e il tag va sul commit che lo squash ha scritto su `main`, l'unico che `main` contiene. Il tag va creato **annotato**: la verifica qui sotto cerca `vX.Y.Z^{}`, che un tag leggero non ha, e `git describe` senza `--tags` non lo vede. Con la 0.6.0 un tag leggero è rimasto in locale e il rilascio non è partito.

Il resto lo fa `.github/workflows/release.yml`, sul push di un tag `v*`: controlla che il tag corrisponda a `version`, rilancia il gate, la build e il test del tarball, pubblica su npm con trusted publishing (OIDC) e provenance, e crea la release su GitHub con le note generate. Niente `pnpm publish` dal terminale: quello che finisce su npm esce da un tag, e da nient'altro.

Il rilascio è fatto quando lo confermano tre cose: `git ls-remote --tags origin` mostra `vX.Y.Z^{}`, cioè il tag annotato arrivato sul remoto; il workflow «Rilascio» sul tag è verde; `curl -fsS https://registry.npmjs.org/@elia97%2Fofficina/X.Y.Z` risponde con il manifesto della versione. `npm view`, anche con `@X.Y.Z`, passa invece dal documento aggregato del pacchetto, che arriva da una CDN e per qualche minuto dopo la pubblicazione può ancora rispondere 404.

Le action si richiamano per tag, quindi **una versione senza tag non è adottabile**: `doctor` chiede ai progetti la stessa versione del pacchetto installato, e un tag che non esiste non si può scrivere in un workflow.

Una volta sola, a mano: su npmjs.com il trusted publisher per `Elia97/officina` e `release.yml`; su GitHub un ruleset sui tag `v*` che ne vieta modifica e cancellazione, e un ruleset `main` sul branch di default, senza eccezioni, che vieta il push forzato e la cancellazione e chiede una PR, unita solo con lo squash, e il controllo «Gate, build e pacchetto impacchettato» verde. Il controllo è legato a GitHub Actions (`integration_id` 15368): uno stato con lo stesso nome scritto da altri, come quello di `signoff`, non lo soddisfa. Il ruleset lo chiede con il `name:` del job in `ci.yml`, quindi rinominare il job ferma ogni PR su «Expected — Waiting for status» finché il ruleset non lo segue.

## Generatori

`officina gen` avvolge plop con i generatori e i template del pacchetto, e scrive nel progetto da cui lo lanci: `section`, `page`, `component`, `collection`. `plop` e `ts-morph` sono dipendenze del pacchetto, non del progetto.

I generatori scrivono codice che deve incastrarsi nello scaffold, quindi il progetto deve avere i punti di aggancio che si aspettano: i moduli che il codice generato importa, l'elenco è `src/lib/contract.ts`, e i file in cui iniettano, con la forma su cui l'iniezione conta. Sono le prime due sezioni di `officina doctor`. Finché manca qualcosa il pre-volo del generatore si ferma prima di scrivere un solo file.

**Le foto su Cloudinary.** Con `images: 'cloudinary'` in `officina.config.ts`, una sezione con la foto nasce già per Cloudinary, in `gen section` come nella prima sezione di `gen collection`. Lo schema usa `photoSchema` da `../common` e non riceve il contesto di Astro, il contenuto parte da `public_id: '<PUBLIC_ID>'` con il testo alternativo, e il componente passa la foto a `Photo`. La fonte vale per tutto il progetto: la domanda resta «la sezione ha una foto?». I due punti di aggancio li fissa officina, e il progetto li adegua al modulo di Cloudinary che ha già, anche con un involucro sottile:

- `export const photoSchema` in `src/lib/schemas/common.ts`, un oggetto con `public_id` e `alt`;
- `src/components/ui/photo.astro`, con le props `publicId`, `alt`, `widths`, `sizes` e un `class` facoltativo; la sezione generata gli passa le stesse misure che con le foto locali passa a `<Image>`.

Che le props coincidano non lo controlla `doctor`, che guarda solo che il file esista: lo dice `pnpm run check` nel post-gen. Il segnaposto `'<PUBLIC_ID>'` lo trova `check placeholders`, che guarda `src/content/` e ferma il deploy finché la sezione non ha la sua foto.

**Il pannello dei contenuti.** Con `@elia97/pannello` fra le dipendenze del sito, i generatori registrano nel pannello ciò che creano, nei due registri che il pacchetto legge: `gen:collection` a sezioni apre la pagina in `src/lib/panel/pages.ts`, con il titolo dal percorso della pagina e la prima sezione, e `gen:section` aggiunge la sezione nel `sections` della sua pagina, con il titolo, il file del contenuto nella lingua di default, lo schema e il componente; se la pagina non c'è ancora, la apre. `gen:collection` di dati o di documenti aggiunge la sua voce in `src/lib/panel/collections.ts`, con cartella, formato `yaml` o `markdown`, schema e componente. Una sezione con lo stesso nome di una già registrata in un'altra pagina entra con la collection davanti a tutti e due i nomi, `<collection><Sezione>SectionSchema` e `<Collection><Sezione>`. Il pacchetto lo legge `officina gen` da `package.json`, fra `dependencies` e `devDependencies`; senza, i registri non si toccano.

Il componente serve al canvas, l'anteprima accanto al modulo che il pannello ha dalla 0.4.0. Per una sezione è quello che il generatore scrive già. Per una collection di dati o di documenti, solo con il pannello, `gen:collection` scrive anche `src/components/<collection>/<collection>-entry.astro`, che riceve `entry` con `id`, `collection` e `data` e, per i documenti, il corpo nel suo `<slot />`. Il tipo di `data`, `<Collection>Entry`, lo esporta lo schema, anche lui solo con il pannello: senza, nessun file generato lo userebbe, e chi scrive la pagina prende il tipo da `CollectionEntry` di `astro:content` o lo aggiunge allo schema. La pagina di dettaglio usa lo stesso componente, `<ServicesEntry {entry}><Content /></ServicesEntry>`, così il canvas mostra ciò che mostra il sito. Una collection senza pagina di dettaglio può farne a meno: si tolgono il file, l'import e `component`, e la voce resta senza canvas.

Con i componenti nei registri, `src/lib/panel/pages.ts` e `collections.ts` importano da `src/components/`. Dove i confini di fallow lo vietano a `src/lib/`, il sito dà ai due file una zona loro, e un test che li importa gira con il plugin di Astro, nel progetto di Vitest dei componenti. Il limite di 200 righe per file del preset di Biome per i due registri non vale: i generatori scrivono ogni voce nello stesso oggetto letterale, e un registro diviso in più file non lo riconoscono.

Con il pannello una sezione con la foto usa `imageSchema()` del pacchetto, `{ src, alt }`, qualunque sia `images`: la foto la carica il pannello su Cloudinary, e il pannello non riconosce né `image()` di Astro né `photoSchema`. Lo schema non riceve il contesto di Astro, il contenuto parte da `src: '/<IMAGE_SRC>'`, un percorso del sito che lo schema accetta e che `check placeholders` ferma, e il componente passa la foto a `src/components/ui/panel-image.astro`, con le props `src`, `alt`, `widths`, `sizes` e un `class` facoltativo, che il sito porta.

Gli schemi generati portano su ogni campo l'etichetta del modulo del pannello, `.meta({ label })`, con il pannello e senza: titolo, testo in un'area di testo, foto e pulsanti per una sezione, titolo, descrizione, data di pubblicazione e bozza per una collection.

Un progetto aggiunge i propri generatori con un file `officina.generators.mjs` nella radice, con la firma di un plopfile: `export default function (plop)`. È un'estensione avanzata e non è parte dell'API del pacchetto: è legata alla firma di plop, quindi una major di plop può romperla.

I test dei generatori girano sui punti di aggancio del progetto di prova, copiati da `vetrina`. Che un progetto vero li abbia ancora lo verifica `doctor`, non i test.
