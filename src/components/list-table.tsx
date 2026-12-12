import { DataTable, type DataTableProps } from '@konnectere/ui';
import type { RowData } from '@tanstack/react-table';

export type ListTableProps<TData extends RowData> = Omit<
  DataTableProps<TData>,
  'disablePagination' | 'manualPagination' | 'rowCount' | 'pagination' | 'onPaginationChange'
>;

/**
 * `DataTable` que muestra todas las filas recibidas, sin paginar en cliente (la paginación es por cursor y se hace
 * con "Cargar más"). `disablePagination` de la UI sólo oculta los controles pero sigue cortando en `pageSize`.
 */
export function ListTable<TData extends RowData>(props: ListTableProps<TData>) {
  return (
    <DataTable<TData>
      {...props}
      disablePagination
      manualPagination
      rowCount={props.data.length}
      pagination={{ pageIndex: 0, pageSize: Math.max(props.data.length, 1) }}
    />
  );
}
