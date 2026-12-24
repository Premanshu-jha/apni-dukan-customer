import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/**
 * A picture through Android's share sheet (the app's web view has no navigator.share): written to the app's cache first,
 * as the sheet shares files. 'failed' when it couldn't be written or the sheet couldn't open; closing the sheet is not a
 * failure.
 */
export async function sharePngInApp(blob: Blob, file: string, title: string, text?: string): Promise<'done' | 'failed'> {
  try {
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
      reader.onerror = () => reject(reader.error ?? new Error('read'))
      reader.readAsDataURL(blob)
    })
    const { uri } = await Filesystem.writeFile({ path: file, data, directory: Directory.Cache })
    await Share.share({ title, ...(text ? { text } : {}), files: [uri], dialogTitle: title })
    return 'done'
  } catch (e) {
    return /cancel/i.test(e instanceof Error ? e.message : String(e)) ? 'done' : 'failed'
  }
}
