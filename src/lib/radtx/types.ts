export interface RadtxThresholds {
  minPercentage: number; // a station below this is "bad"
  minStations: number;   // a section+direction needs MORE than this many stations to count
  badStations: number;   // a loco is bad with MORE than this many bad stations
}

export const DEFAULT_THRESHOLDS: RadtxThresholds = { minPercentage: 90, minStations: 2, badStations: 3 };

export interface StationRef {
  /** hyphenated station code -> section short name */
  byCode: Map<string, string>;
  /** station id (text) -> section short name */
  byId: Map<string, string>;
}

export interface RadtxOptions {
  stations: StationRef;
  /** section short name -> long name shown in Sheet3 */
  longNames: Map<string, string>;
  /** data folder name -> section short name, for stations missing from the Station list */
  folderAliases: Record<string, string>;
  makeOf: (loco: string) => string | undefined;
  primaryMake: string;
  thresholds: RadtxThresholds;
  /** Loco ids to skip (the admin ignore list). When not given, the list is read from the database. */
  ignoreLocos?: Set<string>;
  /** Called while working, so the screen can show a progress bar. */
  onProgress?: (p: import("../progress-stages").ProgressEvent) => void;
}

export interface RadtxRow {
  station: string;
  direction: "Nominal" | "Reverse";
  loco: string;
  percentage: number | null;
  date: string; // dd/mm/yy
  folder: string;
}

/** loco -> date -> [isBad, bad section short names] */
export type LocoResults = Map<string, Map<string, { isBad: boolean; badSections: Set<string> }>>;

export interface RadtxResult {
  workbook: Uint8Array;
  skipped: { path: string; reason: string }[];
  warnings: string[];
  stats: {
    filesRead: number;
    locosChecked: number;
    trialsProcessed: number;
    badLocos: number;
    ignoredGroups: number;
    /** loco ids skipped because they are on the admin ignore list */
    ignoredLocos?: string[];
    inMaster: number;
    addedToSheet2: number;
    unmappedStations: { station: string; folder: string; rows: number }[];
    badRows: { loco: string; date: string; company: string; section: string }[];
  };
}
