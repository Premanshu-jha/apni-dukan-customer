/**
 * Why a build with this VITE_SUPPORT_EMAIL must not go out, or null when it may. The address stands on Contact and Help, on the sign-in
 * screens and in the policies, so vite.config.ts stops the build rather than ship a stand-in or an empty line. Not set, or set to
 * nothing: fine, the app shows its own (src/lib/config.ts).
 */
export function supportEmailProblem(value: string | undefined): string | null {
  if (!value) return null
  const domain = /^[^\s@]+@([^\s@]+\.[^\s@.]+)$/.exec(value)?.[1].toLowerCase()
  if (!domain) return 'VITE_SUPPORT_EMAIL is not an email address (or has a space in it)'
  // Names kept for examples and tests (RFC 2606): no mail ever arrives there
  if (/(^|\.)example\.[a-z.]+$|\.(example|test|invalid|localhost)$/.test(domain)) return 'VITE_SUPPORT_EMAIL is a stand-in address: customers would write to nobody'
  return null
}
