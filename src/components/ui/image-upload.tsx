import { useId, useRef, useState } from 'react'
import { ImageUpIcon, LoaderCircleIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { ImageType } from '@/consts/image-types'
import { cn, uuidv4 } from '@/lib/utils'
import { Images } from '@/server/db/schema'
import { imagesPath } from '@/server/image-paths'

const accepted = ['image/jpeg', 'image/png', 'image/webp']
const maxBytes = 10 * 1024 * 1024

interface ImageUploadProps {
  className?: string | undefined
  onUploadCompleteAction: (image: Images) => void
  disabled?: boolean
  type: ImageType
}

/** Uploads one image to the app's private storage through /api/images. */
export default function ImageUpload({
  className,
  onUploadCompleteAction,
  disabled = false,
  type
}: ImageUploadProps) {
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const [uploading, setUploading] = useState(false)

  async function upload(file: File) {
    if (!accepted.includes(file.type)) {
      toast.error('Choose a JPEG, PNG or WebP image.')
      return
    }
    if (file.size > maxBytes) {
      toast.error('Images must be 10 MB or smaller.')
      return
    }
    setUploading(true)
    try {
      const response = await fetch(imagesPath, {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file
      })
      const result = (await response.json().catch(() => ({}))) as {
        key?: string
        error?: string
      }
      if (!response.ok || !result.key)
        throw new Error(result.error ?? 'The image could not be uploaded.')
      onUploadCompleteAction({ id: uuidv4(), key: result.key, type })
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'The image could not be uploaded.'
      )
    } finally {
      setUploading(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className={cn('flex flex-col', className)}>
      <input
        ref={input}
        id={id}
        type='file'
        accept={accepted.join(',')}
        className='sr-only'
        tabIndex={-1}
        disabled={disabled || uploading}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void upload(file)
        }}
      />
      <Button
        type='button'
        disabled={disabled || uploading}
        onClick={() => input.current?.click()}
        aria-label={`Upload ${type} image`}
        aria-describedby={id + '-hint'}
      >
        {uploading ? (
          <LoaderCircleIcon className='mr-2 size-4 animate-spin' />
        ) : (
          <ImageUpIcon className='mr-2 size-4' />
        )}
        {uploading ? 'Uploading…' : 'Choose image'}
      </Button>
      <span id={id + '-hint'} className='text-muted-foreground mt-1 text-xs'>
        JPEG, PNG or WebP up to 10 MB
      </span>
    </div>
  )
}
