import '@tanstack/react-start/server-only'
import { getBetterAuth } from './auth'
import { readAuthEnv } from './auth-env'
import { createImageHandler } from './image-handler'
import { imageStore } from './image-store'
import { legacyUploadUrl } from '@/lib/uploads'

export function handleImageRequest(request: Request) {
  const env = readAuthEnv()
  return createImageHandler(imageStore(), {
    origin: new URL(env.BETTER_AUTH_URL!).origin,
    allowedEmails: env.AUTH_ALLOWED_EMAILS,
    getSession: (headers) => getBetterAuth().api.getSession({ headers }),
    legacyUrl: legacyUploadUrl
  })(request)
}
