import type { AstroIntegration } from 'astro'

/** Move configured CSP meta elements in prerendered HTML to the start of the head, after charset. Supports Astro's security.csp and Astro 5's experimental.csp. */
export default function staticCsp(): AstroIntegration
