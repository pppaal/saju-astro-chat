/** Is this address a photo in our own store (Vercel Blob)? For the server and the browser. */
const OWN_STORE_HOST = '.public.blob.vercel-storage.com'

export function isInOwnPhotoStore(address: string | null | undefined): boolean {
  if (!address) return false
  try {
    const url = new URL(address)
    return url.protocol === 'https:' && url.hostname.endsWith(OWN_STORE_HOST)
  } catch {
    return false
  }
}
