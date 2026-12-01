import { create } from 'zustand';

export type ItemKind = 'empty' | 'clock' | 'sapling';

export interface FusionRecord {
  id: string;
  name: string;
  time: string;
  icon: string;
}

interface FusionState {
  selectedLeft: ItemKind;
  selectedRight: ItemKind;
  history: FusionRecord[];
  selectItem: (side: 'left' | 'right', item: ItemKind) => void;
}

export const useFusionStore = create<FusionState>((set) => ({
  selectedLeft: 'empty',
  selectedRight: 'empty',
  history: [],
  selectItem: (side, item) => set(side === 'left' ? { selectedLeft: item } : { selectedRight: item }),
}));
