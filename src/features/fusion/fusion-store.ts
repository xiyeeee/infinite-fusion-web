import { create } from 'zustand';

export type ItemKind = 'clock' | 'sapling' | 'tree';
export type FusionStatus = 'idle' | 'fusing' | 'completed';

export interface FusionRecord {
  id: string;
  name: string;
  time: string;
  icon: string;
}

interface FusionState {
  selectedLeft: ItemKind;
  selectedRight: ItemKind;
  status: FusionStatus;
  history: FusionRecord[];
  selectItem: (side: 'left' | 'right', item: ItemKind) => void;
  fuse: () => void;
}

const initialHistory: FusionRecord[] = [
  { id: 'record-1', name: '星尘灯笼', time: '今天 14:32', icon: '✧' },
  { id: 'record-2', name: '月光苔藓', time: '昨天 21:08', icon: '❋' },
  { id: 'record-3', name: '时之沙漏', time: '昨天 18:46', icon: '⌛' },
];

export const useFusionStore = create<FusionState>((set) => ({
  selectedLeft: 'clock',
  selectedRight: 'sapling',
  status: 'idle',
  history: initialHistory,
  selectItem: (side, item) => set(side === 'left' ? { selectedLeft: item } : { selectedRight: item }),
  fuse: () => {
    set({ status: 'fusing' });
    window.setTimeout(() => {
      set((state) => ({
        status: 'completed',
        history: [
          { id: crypto.randomUUID(), name: '时光古树', time: '刚刚', icon: '✦' },
          ...state.history,
        ],
      }));
      window.setTimeout(() => set({ status: 'idle' }), 2400);
    }, 1500);
  },
}));
