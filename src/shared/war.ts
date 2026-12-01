export interface ArmyView {
  id: number;
  polity: number;
  size: number;
  status: string;
  x: number;
  y: number;
  goal: number;
  naval: boolean;
  path: number[];
  siege: number;
}
export interface WarMap {
  armies: ArmyView[];
  battles: { id: number; tile: number; year: number }[];
  sieges: { id: number; tile: number; army: number; radius: number }[];
}
