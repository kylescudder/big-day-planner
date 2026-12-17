import { getRouteApi } from '@tanstack/react-router'
import { ImageType } from '@/consts/image-types'
import { GuestKeyScreen } from '@/features/home/guest-key-screen'

const routeApi = getRouteApi('/')

export function HomePage() {
  const { images } = routeApi.useLoaderData()
  const backgroundImage = images.find(
    (image) => image.type == ImageType.LANDING
  )
  // Guests can always enter their code, even before a landing image is set.
  return <GuestKeyScreen backgroundImage={backgroundImage} />
}
