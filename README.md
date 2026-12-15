# astro-helmet

Render an Astro document head from layout defaults and page data. `Helmet` merges tags, orders resource hints and supplies a UTF-8 charset and viewport. It runs during the build or server render and ships no client-side JavaScript of its own. Supports Astro 4–7.

[Quick start](#quick-start) · [Layout and page data](#layout-and-page-data) · [Preload an Astro image](#preload-an-astro-image) · [CSP guide](docs/csp.md) · [Upgrading](#upgrading)

## Quick start

```sh
npm install astro-helmet
```

In `src/pages/index.astro`, place `Helmet` where the document's `<head>` belongs.

```astro title="src/pages/index.astro"
---
import Helmet, { type HeadItems } from 'astro-helmet'

const headItems: HeadItems = {
  title: 'Field notes',
  meta: [{ name: 'description', content: 'Walks along the Victorian coast.' }]
}
---

<!doctype html>
<html lang="en">
  <Helmet {headItems} />
  <body><h1>Field notes</h1></body>
</html>
```

If your layout already owns `<head>`, use `<Helmet {headItems} options={{ omitHeadTags: true }} />` near its start. Keep the charset within the first 1024 document bytes and the base URL ahead of relative resource URLs.

## Layout and page data

Pass defaults first and page overrides last. Set `site` in Astro's config to your production origin. In `src/layouts/Layout.astro`, use the page's public path to generate its canonical and Open Graph URLs.

```astro title="src/layouts/Layout.astro"
---
import Helmet, { createSeoHead, type HeadItems } from 'astro-helmet'

interface Props {
  path: string
  headItems: HeadItems
}
const { path, headItems } = Astro.props
const defaults = createSeoHead({
  title: headItems.title || 'Field notes',
  site: Astro.site,
  path,
  openGraph: { image: { url: '/site-cover.jpg', alt: 'Field notes cover' } },
  link: [{ rel: 'icon', href: '/favicon.svg' }]
})
---

<!doctype html>
<html lang="en">
  <Helmet headItems={[defaults, headItems]} />
  <body><slot /></body>
</html>
```

The browser title and `og:title` merge independently. The layout uses the page title when it generates its defaults, so a page with plain `HeadItems` gets its own social title and the shared cover.

```astro title="src/pages/map.astro"
---
import Layout from '../layouts/Layout.astro'

const headItems = {
  title: 'Trail map',
  meta: [{ name: 'description', content: 'Find the coastal walking trails.' }]
}
---

<Layout path="/map" {headItems}><h1>Trail map</h1></Layout>
```

A page can also supply a distinct social title and image with `createSeoHead()`, as in `src/pages/coast.astro`. Pass `Astro.site` to resolve the image paths.

```astro title="src/pages/coast.astro"
---
import Layout from '../layouts/Layout.astro'
import { createSeoHead } from 'astro-helmet'

const headItems = createSeoHead({
  title: 'The coastal track',
  titleTemplate: '%s | Field notes',
  description: 'A morning walk at Cape Schanck.',
  site: Astro.site,
  openGraph: {
    title: 'Walk the coast at Cape Schanck',
    type: 'article',
    image: { url: '/cape.jpg', alt: 'Cape Schanck' }
  },
  twitter: { card: 'summary_large_image', image: '/cape.jpg' },
  jsonLd: { '@type': 'Article', headline: 'The coastal track' }
})
---

<Layout path="/coast" {headItems}><h1>The coastal track</h1></Layout>
```

Use the public route for `path`, or pass its absolute URL as `canonical`. For a dynamic article, use its published path from your routing or content data. With `build.format: 'file'`, Astro adds `.html` to `Astro.url.pathname` during prerendering. If your host serves `/coast`, the example above keeps both the canonical and `og:url` at `https://example.com/coast` even when the output file is `coast.html`. [Astro build format and URLs](https://docs.astro.build/en/reference/configuration-reference/#effect-on-astrourl)

Supply `openGraph` or `twitter` to generate that set of social tags. Both use the formatted page title and the page description, when present, unless you supply a title or description for that network. Open Graph defaults to `type: 'website'` and uses the canonical URL when available. Twitter defaults to `summary_large_image` when you supply `twitter.image` and `summary` otherwise. Use the helper’s `meta` array for extra fields such as `article:published_time` or to override a generated tag, for example `{ name: 'twitter:title', content: 'Coastal walks' }`.

The helper treats blank URLs as missing. A blank `canonical` falls back to `site` and `path`, and a blank `openGraph.url` falls back to the canonical URL. Use `/` explicitly for the homepage. Blank alternate links and image URLs are skipped. When a page changes the inherited Twitter image, supply fresh `imageAlt` text. Helmet drops the old image's unkeyed alt text.

The helper also accepts `robots` as a string or `RobotsOptions`, `noindex`, `nofollow`, `alternates` as `{ hrefLang, href }[]`, and additional `meta` and `link` arrays. `titleTemplate` replaces each `%s` with the literal title. A string without a placeholder is appended to the title. You can also supply a function. The `noindex` and `nofollow` shortcuts override their respective directives in a robots string or options object. Other directives such as `max-snippet` carry through.

## Head items

`headItems` accepts one `HeadItems` object or an array of them. The final title must contain a non-whitespace character. All other fields are optional.

| Field                         | Input                                                                  |
| ----------------------------- | ---------------------------------------------------------------------- |
| `title`                       | A string, escaped as HTML text                                         |
| `base`, `meta`, `link`        | Arrays of HTML attribute objects                                       |
| `style`, `script`, `noscript` | Arrays of attribute objects with optional `textContent` or `innerHTML` |
| `jsonLd`                      | One JSON-serializable object with `@type`, or an array of such objects |

Import `HeadItems`, `MetaItem`, `LinkItem`, `ScriptItem`, `StyleItem`, `NoscriptItem`, `JsonLdItem`, `SeoHeadOptions` and `HelmetOptions` from `astro-helmet` for TypeScript. Use HTML attribute spellings such as `crossorigin`, `fetchpriority` and `'http-equiv'`. Custom attributes are supported. HTML boolean attributes such as `defer` and `disabled` appear when true and are omitted when false. `hidden: false` and `crossorigin: false` omit those attributes. Use `crossorigin: 'anonymous'` to request anonymous CORS. Value attributes such as `content`, `aria-*` and `data-*` serialize booleans as `"true"` or `"false"`. Use `null` or `undefined` to omit any attribute. `key`, `priority`, `tagName`, `textContent` and `innerHTML` are reserved.

Use `jsonLd` for structured data. Each object becomes a separate `application/ld+json` script with a generated `https://schema.org` context. The serializer escapes `<` inside JSON values. Titles and ordinary string attribute values are HTML-escaped. Script and style `textContent` carry executable JavaScript or CSS and require trusted source code. Helmet inserts a backslash in literal script and style closing tags. Code that needs the exact source text, such as a JavaScript raw template, should live in an external file. Helmet rejects script text that would consume following markup. `innerHTML` is trusted raw markup. Keep raw HTML, event handlers and resource URLs under application control.

## How merging works

| Item                                    | Merge behavior                                                                                                                                                                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `base`                         | The last nonempty title string and the last base element win.                                                                                                                                                                                      |
| `meta`                                  | Match by `property`, `name`, `http-equiv` or charset, including `media` in the key. `name` and `http-equiv` match case-insensitively. Items such as `itemprop`-only tags accumulate. Supply your own charset or viewport to override that default. |
| `link`                                  | Keep the last canonical. Match DNS hints by relation and `href`, preconnections also by credential mode, and preloads by relation, `href`, `as`, `type`, effective CORS mode, `media`, `imagesrcset` and `imagesizes`. Other links accumulate.     |
| `style`, `script`, `noscript`, `jsonLd` | Append in source order. A stable `key` can replace `style`, `script` or `noscript` entries. JSON-LD blocks accumulate.                                                                                                                             |

An explicit string `key` on `meta`, `link`, `style`, `script` or `noscript` takes precedence over automatic matching within that tag type. Use the same key in layout and page, for example `script: [{ key: 'analytics', src: '/page.js', defer: true }]`. A replacement normally keeps the first match’s position before priority sorting. An explicitly keyed image field that moves to a different image follows its new root.

### Open Graph images

A page with its own social images supplies the **complete ordered list** for that page. In the layout example above, the coast page shares `cape.jpg` with its own alt text. A page that omits `openGraph.image` or passes `image: []` inherits `site-cover.jpg`. The helper skips blank image URLs. An empty CMS gallery, including one with only blank entries, falls back to the site artwork.

| Page input                         | Images in the merged head                       |
| ---------------------------------- | ----------------------------------------------- |
| Omitted or `image: []`             | All inherited images and their metadata         |
| `image: articlePhoto`              | Just `articlePhoto`, with its supplied metadata |
| `image: [articlePhoto, siteCover]` | Both images, article first                      |

Order matters for social previews. Open Graph gives the first image preference. Helmet keeps each image’s alt text, dimensions and MIME type with its URL. When listing an image again, include the fields you want to publish, even if the layout used the same URL. [Open Graph arrays and structured properties](https://ogp.me/#array)

Raw `meta` entries follow the same rule. An unkeyed `og:image` or `og:image:url` starts a replacement list for that input. For a targeted override, give a layout image root a key such as `key: 'cover'`, then use the same key on the page’s replacement root. Put the replacement’s `og:image:alt` and other fields immediately after it. Other images retain their positions. Use the exact, case-sensitive property names `og:image` or `og:image:url` and an absolute URL for each raw image root. The `site` option resolves paths supplied through `openGraph.image`. If you set custom tag priorities, keep each image root and its fields together.

## Resource helpers

Import these functions from `astro-helmet`. Each returns an ordinary `link` item except `externalScript`, which returns a `script` item. Positional URLs accept strings or `URL` objects.

| Helper                         | Example                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `dnsPrefetch`, `preconnect`    | `preconnect('https://cdn.example.com', { crossorigin: 'anonymous' })`                                 |
| `preload`                      | `preload('/critical.css', { as: 'style' })`                                                           |
| `preloadFont`                  | `preloadFont('/inter.woff2', { type: 'font/woff2' })` defaults to anonymous CORS                      |
| `preloadImage`                 | `preloadImage('/hero.jpg', { fetchpriority: 'high' })` or `preloadImage({ imagesrcset, imagesizes })` |
| `modulepreload`                | `modulepreload('/entry.mjs')` defaults to the script destination                                      |
| `stylesheet`, `externalScript` | `stylesheet('/site.css')` and `externalScript('/analytics.js', { defer: true })`                      |

Preload resources the current page needs early. Match the consuming element's URL, destination (`as`) and CORS mode so the browser can reuse its request. Restrict preconnections to origins needed early.

When the layout and page declare hints for the same URL, Helmet uses the relation to interpret `crossorigin`. An empty value (`crossorigin=""`) means `anonymous`. Pass `crossorigin: false` to omit the attribute.

| Hint            | How `crossorigin` affects matching                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `preload`       | Helmet distinguishes omitted, anonymous and `use-credentials` so each preload can match its consumer.                                          |
| `modulepreload` | Omitted and anonymous match. `use-credentials` is distinct. Omitting `as` matches `as="script"`.                                               |
| `preconnect`    | Omitted and `use-credentials` match. Helmet keeps anonymous hints separate because cross-origin resources can use a different connection pool. |
| `dns-prefetch`  | DNS resolution needs no credentials, so the attribute has no effect on matching.                                                               |

### Preload an Astro image

Place a photo at `src/assets/coast.png`. In `src/pages/hero.astro`, use the same `getImage()` result for the preload and the `<img>`. The example assumes your CSS displays this hero at the full viewport width. Set `sizes` to match the image's displayed width in your layout.

```astro title="src/pages/hero.astro"
---
import { getImage } from 'astro:assets'
import Helmet, { preloadImage } from 'astro-helmet'
import hero from '../assets/coast.png'

const image = await getImage({
  src: hero,
  widths: [480, 960],
  format: 'webp',
  loading: 'eager',
  fetchpriority: 'high'
})
const srcset = image.srcSet.attribute
const sizes = '100vw'
const headItems = {
  title: 'The coast',
  link: [
    preloadImage({
      imagesrcset: srcset,
      imagesizes: sizes,
      fetchpriority: 'high'
    })
  ]
}
---

<!doctype html>
<html lang="en">
  <Helmet {headItems} />
  <body>
    <main>
      <h1>The coast</h1>
      <img
        {...image.attributes}
        src={image.src}
        {srcset}
        {sizes}
        alt="Cliffs above the sea"
      />
    </main>
  </body>
</html>
```

The object overload permits a responsive preload without a fallback `href`. Width descriptors such as `480w` need `imagesizes`. When an image uses `src` as its density fallback, include that URL as an explicit `1x` candidate in both source sets. [Astro image API](https://docs.astro.build/en/reference/modules/astro-assets/#getimageresultsrcset)

## Options and ordering

| `HelmetOptions` | Behavior                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `omitHeadTags`  | Defaults to `false`. Set to `true` to insert the tags inside an existing `<head>`.                                                                                                  |
| `validate`      | Defaults to enabled in Astro dev mode. Supply `true`, `false` or `HeadValidationOptions`. Issues are logged during rendering.                                                       |
| `applyPriority` | Replaces the default priority function. Return each tag with a numeric `priority`. For a single resource, set `priority` directly on its item.                                      |
| `csp`           | Defaults to `false`. Registers script and style hashes and sources when Astro exposes its configured CSP API. Stable in Astro 6–7 and tested with experimental CSP in Astro 5.18.2. |
| `baseUrl`       | Effective URL of a manually rendered `<base href>` placed before Helmet. Resolves resource URLs for CSP and integrity checks.                                                       |

Lower numbers render first. Equal priorities preserve their resolved order. Import maps precede async modules and modulepreloads by default. Non-async modules share a priority with deferred classic scripts, so a page can declare a deferred setup script before its dependent module.

| Priority          | Tags, in order                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------- |
| −4 through 0      | Charset, viewport, base, HTTP-equivalent meta, title                                     |
| 10, 11, 19, 20    | Preconnect, DNS prefetch, import map, async script                                       |
| 30, 40, 50, 51    | Style containing `@import`, ordinary script, stylesheet link, other inline style         |
| 60, 70, 80        | Preload and modulepreload, deferred and non-async module scripts, prefetch and prerender |
| 90, 100, 105, 110 | Other links, other meta, JSON-LD, remaining tags                                         |

Call `validateHeadItems(headItems, options)` in Astro code for structured diagnostics with `code`, `severity`, `message`, and optional `tagName` and `path`. Checks cover SEO fields, URLs, resource hints, inline content, JSON-LD and optional subresource integrity. `requireDescription` defaults to `true`. Enable `requireOpenGraphImage` to check images on active Open Graph metadata. For subresource integrity checks, use `validateHeadItems(headItems, { requireSri: true, documentUrl: Astro.url })`. The document URL identifies same-origin resources. Supply an additional `baseUrl` when an earlier manual base changes where relative paths resolve. Passing `baseUrl` alone to this standalone function retains its earlier meaning of document URL. `warnOnInnerHTML` and `warnOnEventAttributes` control the corresponding warnings.

### Content Security Policy

On Astro 6 and 7, prepare request-time CSP in the **page's frontmatter**, before a layout or streaming renderer can send response headers. Pass the returned `PreparedHead` directly into `Helmet` during the same render. If head data crosses a JSON or cache boundary, store ordinary `HeadItems` and prepare it for each request. Put all options, including `omitHeadTags`, on `prepareHead()`.

```astro title="src/pages/prepared.astro"
---
import Helmet, { prepareHead } from 'astro-helmet'

const headItems = {
  title: 'Field notes',
  script: [{ src: '/app.js', defer: true }]
}
const prepared = await prepareHead(Astro, headItems, { csp: true })
---

<!doctype html>
<html lang="en">
  <Helmet {prepared} />
  <body><h1>Field notes</h1></body>
</html>
```

Enable `security.csp` in Astro's config. For prerendered HTML, the `astro-helmet/static-csp` integration places the policy before governed tags. The CSP guide covers installation, deployment modes and policy scope. [CSP guide](docs/csp.md)

## Upgrading

- Replace whitespace-only titles with visible text. Import maps now precede module loads, and non-async module scripts use the deferred priority. Review custom priorities that depended on the former order.
- Check layout and page hints that share a URL. If the page should replace a layout hint even when its CORS mode differs, give both the same explicit `key`. [Resource helpers](#resource-helpers)
- A page’s populated Open Graph image list replaces the layout’s list. Include any desired fallback explicitly. For partial overrides, assign your own keys to raw image roots. [Open Graph images](#open-graph-images)
- Type-checked resource helpers require valid known attributes and take each positional URL only once. Use booleans for `defer`, `disabled` and `nomodule`. The string `'false'` still turns on a boolean HTML attribute. Audit boolean values in custom attributes if you previously used `false` to omit them.
- When deploying CSP, choose the setup for your response or prerendered files. [CSP guide](docs/csp.md)

## Contributing

Use Node 24 and run `npm ci`. Run `npm run verify` for lint, type checks of the package and its tests, coverage, package checks, the release rehearsal and the full npm audit. To exercise the installed package in Astro, use `npm run test:consumer`. It builds the examples from the packaged README and CSP guide. For browser behavior, install the binaries with `npx playwright install` and run `npm run test:browser`. Use `npm run bench` for server-side rendering benchmarks.

### Releases

Pushes to `beta` publish prereleases under npm’s `beta` tag. Pushes to `main` publish stable versions under `latest`. Both wait for the audit, package checks, browsers, and Astro consumer matrix. The release job requests npm provenance and creates a GitHub release at the tested commit. The npm trusted publisher is the repository’s `release.yml` workflow with direct publish enabled. npm tries OIDC first and can use the repository’s optional `NPM_TOKEN` as a fallback.

Use Angular-style commit messages. A `feat:` triggers a minor release. A `fix:`, `perf:` or `chore:` triggers a patch. A `BREAKING CHANGE:` footer triggers a major release, except that `chore:` always gets a patch. Reverting a released change triggers a patch. Ordinary documentation and test commits alone skip publication. Versions come from Git tags, so leave the checked-in manifest version to the release script.

Fetch the release tags with `git fetch origin --tags` and check out the commit you want to preview. Run `npm run release -- --dry-run --branch=beta` to apply beta rules to that checkout, or use `--branch=main` for stable rules. Run `npm run test:release` to exercise publishing, promotion and retries against local services. If npm publishes successfully and the GitHub release fails, rerun the failed workflow at the same commit. It checks the published package’s source revision before completing the GitHub release.

When a beta changes workflow files, land those workflow changes on the default branch first. To release such a beta ahead of the default branch, maintainers can configure the optional `RELEASE_GITHUB_TOKEN` secret with Contents and Workflows write access. The normal release job uses the built-in GitHub token. [GitHub release permissions](https://docs.github.com/en/rest/releases/releases#create-a-release)

## License

[ISC](LICENSE)
