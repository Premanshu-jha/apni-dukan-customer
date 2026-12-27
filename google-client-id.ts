/**
 * Why a build with this VITE_GOOGLE_CLIENT_ID must not go out, or null when it may. With a wrong one "Continue with Google" would stand
 * on the email step and then fail for everybody, so vite.config.ts stops the build. Not set, or set to nothing: fine, no button.
 * It can't tell a Web client from an Android one (they look the same): that is step 5 of the README's list.
 */
export function googleClientIdProblem(value: string | undefined): string | null {
  if (!value) return null
  if (/^GOCSPX-/.test(value)) return 'VITE_GOOGLE_CLIENT_ID holds a client secret: put the client ID there, and make a new secret at Google'
  return /^\d+(-[a-z0-9]+)?\.apps\.googleusercontent\.com$/.test(value) ? null : 'VITE_GOOGLE_CLIENT_ID is not a Google client ID (numbers-letters.apps.googleusercontent.com, no spaces)'
}
