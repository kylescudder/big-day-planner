import { getRouteApi } from '@tanstack/react-router'
import { ImageType } from '@/consts/image-types'
import { GuestKeyScreen } from '@/features/home/guest-key-screen'

const routeApi = getRouteApi('/')

export function HomePage() {
  const { images } = routeApi.useLoaderData()
  const backgroundImage = images.find(
    (image) => image.type == ImageType.LANDING
  )
  if (backgroundImage == undefined) return null

  return <GuestKeyScreen backgroundImage={backgroundImage} />
}
