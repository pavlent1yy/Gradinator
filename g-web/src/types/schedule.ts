export type Teacher = string;
export type Room = string;
export type Subject = string;

export type BellTiming = {
  campus: string;
  profile: string;
  zone: string;
  segments: { start: string; end: string }[];
};

export type Slot = {
  empty: boolean;
  rooms: Room[];
  subjects: Subject[];
  teachers: Teacher[];
  timing?: BellTiming | null;
};

export type Pair = {
  pairNumber: number;
  numerator: Slot | null;
  denominator: Slot | null;
  hasChanges?: boolean;
};

export type Schedule = {
  savedAt?: string;
  group?: string;
  day?: string;
  weekType?: string;
  date?: string; // YYYY-MM-DD
  pairs?: Pair[];
};
