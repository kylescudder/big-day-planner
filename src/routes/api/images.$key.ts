import { createFileRoute } from '@tanstack/react-router'

import { handleImageRequest } from '@/server/images'

export const Route = createFileRoute('/api/images/$key')({
  server: {
    handlers: {
      GET: ({ request }) => handleImageRequest(request)
    }
  }
})
