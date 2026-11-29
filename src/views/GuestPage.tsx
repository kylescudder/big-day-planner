import { getRouteApi } from '@tanstack/react-router'
import { ClientGuestPage } from '@/features/guest/client-guest'

const routeApi = getRouteApi('/guest/$id')

export function GuestPage() {
  const { guestData, ...data } = routeApi.useLoaderData()
  return (
    <div>
      <ClientGuestPage initialGuestData={guestData} {...data} />
    </div>
  )
}
