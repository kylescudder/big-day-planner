import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import ImageUpload from '@/components/ui/image-upload'
import { ImageType } from '@/consts/image-types'
import { uploadUrl } from '@/lib/uploads'
import { Images } from '@/server/db/schema'
import { trpc } from '@/lib/trpc'
import { TrashIcon } from 'lucide-react'
import { useEffect, useState } from 'react'

export function EditImagesForm(props: {
  images: Images[]
  setUploadedImages: (update: (images: Images[]) => Images[]) => void
}) {
  const logoImage = props.images.filter(
    (image) => image.type === ImageType.LOGO
  )[0]

  const [uploadedLogoImage, setUploadedLogoImage] = useState<
    Images | undefined
  >(logoImage)

  const displayedLogoImage = uploadedLogoImage || logoImage

  const rsvpImage = props.images.filter(
    (image) => image.type === ImageType.RSVP
  )[0]
  const footerImage = props.images.filter(
    (image) => image.type === ImageType.FOOTER
  )[0]

  // --- Landing Page Image ---
  const landingImage = props.images.filter(
    (image) => image.type === ImageType.LANDING
  )[0]
  const [uploadedLandingImage, setUploadedLandingImage] = useState<
    Images | undefined
  >(landingImage)
  const displayedLandingImage = uploadedLandingImage || landingImage

  const [uploadedRSVPImage, setUploadedRSVPImage] = useState<
    Images | undefined
  >(rsvpImage)
  const [uploadedFooterImage, setUploadedFooterImage] = useState<
    Images | undefined
  >(footerImage)

  const displayedRSVPImage = uploadedRSVPImage || rsvpImage
  const displayedFooterImage = uploadedFooterImage || footerImage

  // Keeps one new upload per type until the planner saves.
  const addUpload = (image: Images) =>
    props.setUploadedImages((uploads) => [
      ...uploads.filter((upload) => upload.type !== image.type),
      image
    ])

  const handleLogoUpload = (image: Images) => {
    setUploadedLogoImage(image)
    addUpload(image)
  }

  const handleRSVPUpload = (image: Images) => {
    setUploadedRSVPImage(image)
    addUpload(image)
  }
  const handleFooterUpload = (image: Images) => {
    setUploadedFooterImage(image)
    addUpload(image)
  }
  // --- Landing Page Upload Handler ---
  const handleLandingUpload = (image: Images) => {
    setUploadedLandingImage(image)
    addUpload(image)
  }

  const deleteImage = (image: Images | undefined, type: ImageType) => {
    if (image != undefined) {
      if (type === ImageType.LOGO) {
        setUploadedLogoImage(undefined)
      } else if (type === ImageType.RSVP) {
        setUploadedRSVPImage(undefined)
      } else if (type === ImageType.FOOTER) {
        setUploadedFooterImage(undefined)
      } else if (type === ImageType.LANDING) {
        setUploadedLandingImage(undefined)
      }
      trpc.image.delete.mutate(image)
    }
  }

  // Use useEffect to log the state when it changes
  useEffect(() => {
    console.log('Uploaded Logo Image:', uploadedLogoImage)
  }, [uploadedLogoImage])

  useEffect(() => {
    console.log('Uploaded RSVP Image:', uploadedRSVPImage)
  }, [uploadedRSVPImage])

  useEffect(() => {
    console.log('Uploaded Footer Image:', uploadedFooterImage)
  }, [uploadedFooterImage])

  useEffect(() => {
    console.log('Uploaded Landing Image:', uploadedLandingImage)
  }, [uploadedLandingImage])

  const renderImageItem = (image: Images, type: ImageType) => (
    <div className='flex items-center gap-4'>
      {image && (
        <img
          src={uploadUrl(image.key)}
          alt={type}
          className='h-24 w-24 object-contain'
        />
      )}
      <Button
        variant='outline'
        className={`ml-2 ${image == undefined ? `hidden` : ``}`}
        onClick={() => deleteImage(image, type)}
        aria-label={`Delete ${type.toLowerCase()} image`}
      >
        <TrashIcon />
      </Button>
    </div>
  )

  const listStyle = 'overflow-y-auto max-h-64 space-y-1 my-4'

  return (
    <div className='grid gap-4 p-4'>
      <div className='flex flex-col gap-4'>
        <div className='flex items-center'>
          <Label htmlFor='logo'>Logo</Label>
        </div>
        <div className='flex items-center justify-between'>
          <ImageUpload
            onUploadCompleteAction={handleLogoUpload}
            disabled={uploadedLogoImage !== undefined}
            type={ImageType.LOGO}
          />
          {displayedLogoImage ? (
            <ul className={listStyle}>
              {renderImageItem(displayedLogoImage, ImageType.LOGO)}
            </ul>
          ) : null}
        </div>

        <div className='flex items-center'>
          <Label htmlFor='rsvp'>RSVP</Label>
        </div>
        <div className='flex items-center justify-between'>
          <ImageUpload
            onUploadCompleteAction={handleRSVPUpload}
            disabled={uploadedRSVPImage !== undefined}
            type={ImageType.RSVP}
          />
          {displayedRSVPImage ? (
            <ul className={listStyle}>
              {renderImageItem(displayedRSVPImage, ImageType.RSVP)}
            </ul>
          ) : null}
        </div>

        <div className='flex items-center'>
          <Label htmlFor='footer'>Footer</Label>
        </div>
        <div className='flex items-center justify-between'>
          <ImageUpload
            onUploadCompleteAction={handleFooterUpload}
            disabled={uploadedFooterImage !== undefined}
            type={ImageType.FOOTER}
          />
          {displayedFooterImage ? (
            <ul className={listStyle}>
              {renderImageItem(displayedFooterImage, ImageType.FOOTER)}
            </ul>
          ) : null}
        </div>

        {/* --- Landing Page Image Uploader --- */}
        <div className='flex items-center'>
          <Label htmlFor='landing'>Landing Page Image</Label>
        </div>
        <div className='flex items-center justify-between'>
          <ImageUpload
            onUploadCompleteAction={handleLandingUpload}
            disabled={uploadedLandingImage !== undefined}
            type={ImageType.LANDING}
          />
          {displayedLandingImage ? (
            <ul className={listStyle}>
              {renderImageItem(displayedLandingImage, ImageType.LANDING)}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  )
}
