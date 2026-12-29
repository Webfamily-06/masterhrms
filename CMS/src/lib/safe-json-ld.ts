/**
 * FIX-067 (GAP-059): Safe JSON-LD serializer preventing `</script>` breakout XSS.
 * Always use `safeJsonLd(data)` inside `dangerouslySetInnerHTML={{ __html: safeJsonLd(...) }}`.
 */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
