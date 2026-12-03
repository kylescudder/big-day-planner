import { imagesPath } from '@/server/image-paths'

// Images are served by the app from its private Garage bucket.
export function uploadUrl(key: string | null | undefined) {
  return key ? `${imagesPath}/${encodeURIComponent(key)}` : ''
}
