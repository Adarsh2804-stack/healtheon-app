import { Table, THead, TBody, TR, TH, TD } from '../common/Table'
import { Pager, usePaged } from '../common/Pager'
import type { z } from 'zod'
import type { zServiceLine } from '../../types/claraSchemas'

type ServiceLine = z.infer<typeof zServiceLine>

export function ServiceLinesTable({ lines }: { lines: ServiceLine[] }) {
  const { pageItems, pagerProps } = usePaged(lines)
  return (
    <>
    <Table>
      <THead>
        <TR>
          <TH>Line</TH>
          <TH>CPT/HCPCS</TH>
          <TH>Mods</TH>
          <TH>Qty</TH>
          <TH>Billed</TH>
          <TH>Dx Ptrs</TH>
        </TR>
      </THead>
      <TBody>
        {pageItems.map((l) => (
          <TR key={l.lineNumber}>
            <TD>{l.lineNumber}</TD>
            <TD className="font-mono">{l.procedureCode}</TD>
            <TD>{(l.modifiers ?? []).join(', ') || '—'}</TD>
            <TD>{l.quantity}</TD>
            <TD>${l.billedAmount}</TD>
            <TD>{(l.diagnosisPointers ?? []).join(', ') || '—'}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
    <Pager {...pagerProps} noun="lines" />
    </>
  )
}
