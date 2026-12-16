// The 11-character app hash for Google's SMS Retriever: an SMS that contains it is handed to this app without a
// prompt (SmsCodePlugin.java). It depends on the app id and the certificate that signed the installed app, so each
// signing key has its own: the Play App Signing key's for apps from the Play Store, the debug key's for test APKs.
// Google's own definition (https://developers.google.com/identity/sms-retriever/verify, "Computing your app's hash
// string"): SHA-256 of "<app id> <certificate as lowercase hex>", the first 9 bytes, base64, the first 11 characters.
//
// Usage (works in Windows cmd too): node scripts/sms-app-hash.mjs <certificate file> [app id]
//   The certificate: Play Console › Test and release › App integrity › App signing › "App signing key certificate"
//   › Download certificate (deployment_cert.der), or a PEM from
//   keytool -exportcert -rfc -alias <alias> -keystore <keystore> > cert.pem
//   The app id defaults to this app's (capacitor.config.ts).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const [file, appIdArg] = process.argv.slice(2)
if (!file) {
  console.error('Usage: node scripts/sms-app-hash.mjs <certificate .der or .pem> [app id]')
  process.exit(1)
}
const appId = appIdArg ?? /appId:\s*'([^']+)'/.exec(readFileSync(new URL('../capacitor.config.ts', import.meta.url), 'utf8'))[1]

const bytes = readFileSync(file)
const text = bytes.toString('latin1')
const pem = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/.exec(text)
const der = pem ? Buffer.from(pem[1].replace(/\s+/g, ''), 'base64') : bytes
if (der[0] !== 0x30) {
  console.error('That is not a certificate (.der or .pem)')
  process.exit(1)
}

function appHash(id, certificate) {
  const digest = createHash('sha256').update(`${id} ${certificate.toString('hex')}`, 'utf8').digest()
  return digest.subarray(0, 9).toString('base64').slice(0, 11)
}

console.log(`${appId}: ${appHash(appId, der)}`)
