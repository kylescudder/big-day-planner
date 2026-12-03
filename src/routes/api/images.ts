import { createFileRoute } from '@tanstack/react-router'

import { handleImageRequest } from '@/server/images'

export const Route = createFileRoute('/api/images')({
  server: {
    handlers: {
      POST: ({ request }) => handleImageRequest(request)
    }
  }
})
