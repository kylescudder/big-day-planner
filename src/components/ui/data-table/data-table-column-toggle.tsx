import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui'
import { type ReactTable, type RowData } from '@tanstack/react-table'

import { type DataTableFeatures } from '@/components/ui/data-table/table-features'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
import { SlidersHorizontalIcon } from 'lucide-react'

interface DataTableViewOptionsProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>
}

export function DataTableViewOptions<TData extends RowData>({
  table
}: DataTableViewOptionsProps<TData>) {
  return (
    <DropdownMenu>
      <DropdownMenuPrimitive.Trigger asChild>
        <Button
          variant='outline'
          size='sm'
          className='ml-auto hidden h-11 shrink-0 md:flex'
        >
          <SlidersHorizontalIcon className='mr-2 h-4 w-4' />
          View
        </Button>
      </DropdownMenuPrimitive.Trigger>
      <DropdownMenuContent align='end' className='w-[150px]'>
        <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {table
          .getAllColumns()
          .filter(
            (column) =>
              typeof column.accessorFn !== 'undefined' && column.getCanHide()
          )
          .map((column) => {
            return (
              <DropdownMenuCheckboxItem
                key={column.id}
                className='capitalize'
                checked={column.getIsVisible()}
                onCheckedChange={(value) => column.toggleVisibility(!!value)}
              >
                {column.id}
              </DropdownMenuCheckboxItem>
            )
          })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
