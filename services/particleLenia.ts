import { Params } from '../types';

/**
 * Optimized step function with double buffering support.
 */
export function stepPhysicsOptimized(
  positions: Float32Array,
  outPositions: Float32Array,
  uBuffer: Float32Array,
  count: number,
  params: Params,
  dt: number
): void {
  const { mu_k, sigma_k, w_k, mu_g, sigma_g, c_rep } = params;
  const inv_sigma_k_sq = 1 / (sigma_k * sigma_k);
  const inv_sigma_g_sq = 1 / (sigma_g * sigma_g);

  // Optimization: Interaction radius squared.
  const CUTOFF_DIST_SQ = 225.0; // 15^2

  // Pass 1: Compute U for all particles
  for (let i = 0; i < count; i++) {
    const ix = positions[i * 2];
    const iy = positions[i * 2 + 1];
    let sum_U = 0;

    for (let j = 0; j < count; j++) {
      const jx = positions[j * 2];
      const jy = positions[j * 2 + 1];
      const dx = ix - jx;
      const dy = iy - jy;
      
      let r2 = dx * dx + dy * dy;
      
      if (r2 > CUTOFF_DIST_SQ) continue;

      // Self-interaction for U is valid and part of the definition
      if (r2 < 1e-20) r2 = 1e-20;
      
      const r = Math.sqrt(r2);
      const v_k = r - mu_k;
      sum_U += w_k * Math.exp(-(v_k * v_k) * inv_sigma_k_sq);
    }
    uBuffer[i] = sum_U;
  }

  // Pass 2: Compute Forces and Move
  for (let i = 0; i < count; i++) {
    const ix = positions[i * 2];
    const iy = positions[i * 2 + 1];
    const U = uBuffer[i];

    // Precompute dG/dU for particle i
    const v_g = U - mu_g;
    const G = Math.exp(-(v_g * v_g) * inv_sigma_g_sq);
    const dG_dU = G * (-2 * v_g * inv_sigma_g_sq);

    let force_x = 0;
    let force_y = 0;

    for (let j = 0; j < count; j++) {
      // Explicitly skip self-interaction for forces
      if (i === j) continue;

      const jx = positions[j * 2];
      const jy = positions[j * 2 + 1];
      const dx = ix - jx;
      const dy = iy - jy;
      let r2 = dx * dx + dy * dy;

      if (r2 > CUTOFF_DIST_SQ) continue;

      if (r2 < 1e-20) r2 = 1e-20;
      const r = Math.sqrt(r2);

      // --- Repulsion Force ---
      if (r < 1.0) {
        const f_rep = c_rep * (1.0 - r) / r;
        force_x += f_rep * dx;
        force_y += f_rep * dy;
      }

      // --- Growth Force ---
      const v_k = r - mu_k;
      const U_ij = w_k * Math.exp(-(v_k * v_k) * inv_sigma_k_sq);
      const dU_dr = U_ij * (-2 * v_k * inv_sigma_k_sq);
      
      const grad_U_contrib = dU_dr / r;
      const f_growth = dG_dU * grad_U_contrib;
      
      force_x += f_growth * dx;
      force_y += f_growth * dy;
    }

    let newX = ix + dt * force_x;
    let newY = iy + dt * force_y;

    // Safety check for stability
    if (!Number.isFinite(newX)) newX = ix;
    if (!Number.isFinite(newY)) newY = iy;

    outPositions[i * 2] = newX;
    outPositions[i * 2 + 1] = newY;
  }
}
