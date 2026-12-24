import { Icon } from '../../admin/ui'

/** Says which dashboard number the list is showing, with a button to show everything again. */
export function ViewChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#c9cff5] bg-[#eef0fd] pl-3 pr-1.5 text-[12.5px] font-medium text-[#3346d3]">
      {label}
      <button type="button" aria-label={`Clear filter: ${label}`} onClick={onClear} className="grid h-6 w-6 place-items-center rounded hover:bg-white">
        <Icon name="close" className="text-[16px]" />
      </button>
    </span>
  )
}
