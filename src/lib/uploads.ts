import { imagesPath } from '@/server/image-paths'

// Images are served by the app from its private Garage bucket.
export function uploadUrl(key: string | null | undefined) {
  return key ? `${imagesPath}/${encodeURIComponent(key)}` : ''
}

// Images uploaded before the move to Garage. Only the image route uses this,
// for keys not yet copied into the bucket; remove after the copy.
const legacyAppId = 'xgxwpeak3r'
export function legacyUploadUrl(key: string) {
  return `https://${legacyAppId}.ufs.sh/f/${encodeURIComponent(key)}`
}
