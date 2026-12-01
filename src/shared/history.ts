export interface HistoricalFrame {
  war:import('./war').WarMap;
  conflicts: { battles: {id:number;year:number;name:string}[]; sieges: {town:number;year:number;name:string}[] };
  year: number;
  // id, x, y, population, polity, culture, teaching and most recent plague year
  places: Int32Array;
  population: number;
  structures: Uint32Array;
  ownershipRuns:Int32Array;
}
