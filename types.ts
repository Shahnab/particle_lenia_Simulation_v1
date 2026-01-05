export interface Params {
  mu_k: number;
  sigma_k: number;
  w_k: number;
  mu_g: number;
  sigma_g: number;
  c_rep: number;
}

export interface SimulationState {
  particles: Float32Array; // [x0, y0, x1, y1, ...]
  count: number;
}
