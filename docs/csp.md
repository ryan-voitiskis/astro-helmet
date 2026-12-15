# Content Security Policy in Astro

Astro 6 and 7 can deliver a Content Security Policy (CSP) for each page. Helmet can register the hashes of its inline code and the sources of its external scripts and styles with that policy. Choose the setup that matches how you serve the page.

| How the page reaches the browser                                                     | Setup                                                                                                                                                         |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prerendered HTML with Astro's CSP meta element                                       | Enable Astro CSP, add the bundled integration below, and render Helmet with `csp: true`.                                                                      |
| A request-time page, including streamed responses                                    | Enable `security.csp`, await `prepareHead(Astro, headItems, { csp: true })` in the **route's frontmatter**, then pass the result to Helmet or your layout.    |
| Prerendered page with a host or adapter that serves Astro's policy as an HTTP header | Register Helmet's content at build time with `csp: true`. Verify that the deployed response carries the page's full header.                                   |
| Astro 5 prerendered HTML                                                             | On Astro 5.18.2, enable `experimental: { csp: true }` and add `staticCsp()`. Helmet registers hashes and origins when Astro exposes the experimental runtime. |
| Astro 4 and Astro 5 versions without the registration API                            | Helmet renders the head normally. With experimental CSP disabled on Astro 5, registration is skipped.                                                         |

## Prerendered HTML

On Astro 6 and 7, register the integration in `astro.config.mjs` as shown below. On Astro 5.18.2, use `experimental` in place of `security` in this example. [Astro 5 experimental CSP](https://v5.docs.astro.build/en/reference/experimental-flags/csp/)

```js title="astro.config.mjs"
import { defineConfig } from 'astro/config'
import staticCsp from 'astro-helmet/static-csp'

export default defineConfig({
	security: { csp: true },
	integrations: [staticCsp()]
})
```

Use `<Helmet {headItems} options={{ csp: true }} />` in the page or layout. If the layout supplies its own `<head>`, add `omitHeadTags: true`.

A browser applies a meta-delivered policy starting at that element. Astro can emit the completed policy after Helmet's tags in either wrapper mode. At the end of the build, the integration moves existing CSP meta elements to the start of the head, after the encoding declaration. It preserves their order and original markup. The rest of the page, including hashed script and style text, retains its original bytes. The integration processes Astro's emitted HTML routes while CSP is enabled. Put it after integrations that rewrite the head, and configure host-side minifiers to preserve inline script and style text. [CSP meta delivery](https://www.w3.org/TR/CSP3/#meta-element) · [Astro adapter support for static headers](https://docs.astro.build/en/reference/adapter-reference/#staticheaders)

## Request-time pages and shared layouts

Enable `security: { csp: true }` in your existing Astro configuration. Prepare the head in the route, before it hands control to the layout. This lets Astro include the registered sources when it constructs a streaming response's headers.

Create the head in `src/pages/story.astro`.

```astro title="src/pages/story.astro"
---
import { prepareHead, type HeadItems } from 'astro-helmet'
import Layout from '../layouts/Layout.astro'

const headItems: HeadItems = {
	title: 'Story',
	style: [{ textContent: 'main { color: navy; }' }],
	script: [{ src: '/story.js', defer: true }]
}
const prepared = await prepareHead(Astro, headItems, { csp: true })
---

<Layout {prepared}><main>Story</main></Layout>
```

Render it in `src/layouts/Layout.astro`.

```astro title="src/layouts/Layout.astro"
---
import Helmet, { type PreparedHead } from 'astro-helmet'
interface Props {
	prepared: PreparedHead
}
const { prepared } = Astro.props
---

<!doctype html>
<html lang="en">
	<Helmet {prepared} />
	<body><slot /></body>
</html>
```

Pass layout defaults and page overrides together as the second argument, for example `[defaults, pageHead]`. Pass all rendering options to `prepareHead()`. The result is an immutable, in-memory `PreparedHead` with readonly `html` and `omitHeadTags` fields. Pass the object returned by the helper to `<Helmet {prepared} />` on the same request. Each response needs its own registration, so cache reusable input data if needed and prepare it again for each request. With a layout-owned `<head>`, set `omitHeadTags: true` when calling `prepareHead()` and render `<Helmet {prepared} />` inside that element. An application that buffers its entire response can also register CSP inside the ordinary component. The route-frontmatter form works with both streaming and buffering.

## What gets registered

| Input in the final head                      | CSP registration                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Inline scripts, styles and generated JSON-LD | SHA-256 of the inline content, with browser-normalized line endings                                                       |
| External scripts and stylesheet links        | Script or style source for the resource                                                                                   |
| Preloads with `as="script"` or `as="style"`  | Corresponding script or style source                                                                                      |
| Modulepreloads                               | Script for script-like destinations, style for `as="style"`. JSON and text modules require separate policy configuration. |

Same-origin resources use `'self'`. External HTTP(S) URLs register their origin. An explicit `data:` or `blob:` resource registers its scheme for that directive. Configure Astro’s public `site` URL when prerendering pages that use scheme-relative URLs.

Helmet resolves relative URLs using `Astro.url` and the first preceding `<base href>` in its rendered tags. If a layout renders `<base href="https://cdn.example.com/assets/">` before Helmet, pass that same URL as `options.baseUrl` to `prepareHead()` or the component. The integrity checks and CSP then resolve paths against the CDN and treat the page’s own origin as `'self'`.

Supply trusted resource URLs. For cross-origin classic scripts and stylesheets with subresource integrity (SRI), supply matching `integrity` and `crossorigin` attributes. Module scripts and `modulepreload` links already use CORS when `crossorigin` is omitted. The server hosting the resource must allow the request. Add any required font, image, API or analytics directives to Astro's CSP configuration. [Astro CSP configuration](https://docs.astro.build/en/reference/configuration-reference/#securitycsp)

Helmet registers resources through Astro’s generic `script-src` and `style-src` APIs. If your project uses more specific `script-src-elem` or `style-src-elem` directives, include the corresponding resource origins and hashes in those directives. [Astro CSP runtime API](https://docs.astro.build/en/reference/api-reference/#csp)

The default `csp` option is `false`. Enable it on pages where Astro CSP is configured. Verify with a production build and its served response. For a static page inspect the policy's position in the HTML. For a header-delivered policy inspect the **response header** and confirm that the expected inline scripts and styles run. Run these checks on built pages. Astro documents its dev server and `<ClientRouter />` as unsupported for this CSP feature. [Astro CSP limitations](https://docs.astro.build/en/reference/configuration-reference/#securitycsp)
