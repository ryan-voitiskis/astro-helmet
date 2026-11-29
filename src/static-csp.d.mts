import type { AstroIntegration } from 'astro'

/** Move CSP meta elements in prerendered HTML to the start of the head, after charset. Requires Astro 6 or later with security.csp enabled. */
export default function staticCsp(): AstroIntegration
