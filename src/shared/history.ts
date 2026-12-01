export interface HistoricalFrame {
  year: number;
  // id, x, y, population, polity, culture, teaching and most recent plague year
  places: Int32Array;
  population: number;
  structures: Uint32Array;
  ownershipRuns:Int32Array;
}
