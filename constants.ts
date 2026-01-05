import { Params } from './types';

// Preset from the paper/python reference
// mu_k=2.75, sigma_k=1.25, w_k=0.02625, mu_g=0.7, sigma_g=0.16666666666666669, c_rep=1.0
export const PRESET_1: Params = {
  mu_k: 2.75,
  sigma_k: 1.25,
  w_k: 0.02625,
  mu_g: 0.7,
  sigma_g: 0.1667,
  c_rep: 1.0,
};

export const DEFAULT_PARAMS: Params = PRESET_1;

export const PARTICLES_PER_CREATURE = 400;
export const DEFAULT_CREATURE_COUNT = 1;
export const MAX_CREATURE_COUNT = 6;

export const DT = 0.1;
export const CANVAS_SIZE = 800; // Logical size
export const VIEW_SCALE = 22.0; // Represents the coordinate range [-VIEW_SCALE, VIEW_SCALE]
