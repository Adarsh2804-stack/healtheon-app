/**
 * Evidence side-panel state (chat).
 *
 * Clicking a code in any AI bubble opens a single, page-level side panel that
 * shows the source note with that code's evidence highlighted — so the user can
 * read the evidence beside the codes instead of scrolling up and down.
 *
 * In-memory only; resets each session.
 */
import { create } from 'zustand'
import type { EvidenceItem } from '../types'

export interface EvidenceSelection {
  /** Stable key of the selected code (also drives the card's selected ring). */
  codeKey: string
  /** Short label for the panel header, e.g. "J44.1" or a CPT concept. */
  label: string
  /** Category eyebrow, e.g. "ICD-10". */
  category: string
  /** The clinical note the code was derived from. */
  noteText: string
  evidence: EvidenceItem[]
}

interface EvidencePanelState {
  open: boolean
  selection: EvidenceSelection | null
  /** Open/replace the panel, or toggle it shut when the same code is clicked again. */
  select: (sel: EvidenceSelection) => void
  close: () => void
}

export const useEvidencePanelStore = create<EvidencePanelState>((set) => ({
  open: false,
  selection: null,
  select: (sel) =>
    set((s) =>
      s.open && s.selection?.codeKey === sel.codeKey
        ? { open: false, selection: null } // clicking the active code again closes it
        : { open: true, selection: sel }
    ),
  close: () => set({ open: false, selection: null }),
}))
