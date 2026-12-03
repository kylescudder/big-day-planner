import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Checkbox } from '@/components/ui/checkbox'
import { EllipsisIcon } from 'lucide-react'
import { type ColumnDef } from '@tanstack/react-table'
import { type DataTableFeatures } from '@/components/ui/data-table/table-features'
import { DataTableColumnHeader } from '@/components/ui/data-table/data-table-column-header'
import type { Guest } from '@/server/db/schema'
import { EditGuestModal } from '@/features/guests/form/edit-guest-modal'

export interface GuestColumnsProps {
  guests: Guest[]
  onDelete: (guest: Guest) => Promise<void>
  onEdit: (updated: Guest) => void
}

export const getGuestColumns = ({
  guests,
  onDelete,
  onEdit
}: GuestColumnsProps): ColumnDef<DataTableFeatures, Guest>[] => [
  {
    id: 'select',
    meta: { className: 'w-10 px-3' },
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && 'indeterminate')
        }
        onCheckedChange={(val) => table.toggleAllPageRowsSelected(!!val)}
        aria-label='Select all'
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(val) => row.toggleSelected(!!val)}
        aria-label='Select row'
      />
    ),
    enableSorting: false,
    enableHiding: false
  },
  {
    accessorKey: 'name',
    enableHiding: false,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Name' />
    ),
    cell: ({ row }) => {
      const name = `${row.original.forename} ${row.original.surname}`
      return (
        <div className='space-y-1 [overflow-wrap:anywhere]'>
          <div className='font-medium'>{name}</div>
          <div className='text-muted-foreground space-y-1 text-xs md:hidden'>
            <p>{row.original.email}</p>
            <p>{row.original.phone}</p>
            <p>RSVP: {row.original.rsvp ? 'Yes' : 'No'}</p>
          </div>
        </div>
      )
    },
    accessorFn: (row) => `${row.forename} ${row.surname}`
  },
  {
    accessorKey: 'email',
    meta: { className: 'hidden w-[28%] break-all md:table-cell' },
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Email' />
    )
  },
  {
    accessorKey: 'phone',
    meta: { className: 'hidden w-[16%] break-all md:table-cell' },
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Phone' />
    )
  },
  {
    accessorKey: 'rsvp',
    meta: { className: 'hidden w-24 px-2 md:table-cell' },
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="RSVP'd" />
    ),
    cell: ({ row }) => (
      <div className='font-medium'>{row.getValue('rsvp') ? 'Yes' : 'No'}</div>
    )
  },
  {
    id: 'actions',
    meta: { className: 'w-12 px-2' },
    cell: function ActionsCell({ row }) {
      const guest = row.original
      const [editOpen, setEditOpen] = useState(false)

      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant='ghost' className='h-8 w-8 p-0'>
                <span className='sr-only'>Open menu</span>
                <EllipsisIcon className='h-4 w-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              <DropdownMenuLabel>Actions</DropdownMenuLabel>

              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                Edit guest
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => void onDelete(guest)}>
                Delete guest
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <EditGuestModal
            guest={guest}
            guests={guests}
            open={editOpen}
            onOpenChange={setEditOpen}
            onGuestUpdate={onEdit}
          />
        </>
      )
    }
  }
]
