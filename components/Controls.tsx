import React, { useState } from 'react';
import { Params } from '../types';
import { Play, Pause, RotateCcw, ChevronUp, ChevronDown } from 'lucide-react';
import { MAX_CREATURE_COUNT, PARTICLES_PER_CREATURE } from '../constants';

interface ControlsProps {
  params: Params;
  setParams: (p: Params) => void;
  isPlaying: boolean;
  setIsPlaying: (b: boolean) => void;
  onReset: () => void;
  onRandomize: () => void;
  creatureCount: number;
  setCreatureCount: (n: number) => void;
  particleColor?: string;
  setParticleColor?: (c: string) => void;
  bgColor?: string;
  setBgColor?: (c: string) => void;
}

const SliderControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
  tooltip?: string;
  integer?: boolean;
}> = ({ label, value, min, max, step, onChange, tooltip, integer }) => (
  <div className="mb-5">
    <div className="flex justify-between items-center mb-2">
      <label className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 flex items-center gap-1">
        {label}
      </label>
      <span className="text-xs font-mono text-rose-400 bg-neutral-900 px-1.5 py-0.5 rounded border border-white/5">
        {integer ? value.toFixed(0) : value.toFixed(3)}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-rose-600 hover:accent-rose-500"
    />
    {tooltip && <p className="text-[10px] text-neutral-500 mt-1.5">{tooltip}</p>}
  </div>
);

export const Controls: React.FC<ControlsProps> = ({
  params,
  setParams,
  isPlaying,
  setIsPlaying,
  onReset,
  onRandomize,
  creatureCount,
  setCreatureCount
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const updateParam = (key: keyof Params, val: number) => {
    setParams({ ...params, [key]: val });
  };

  return (
    <div 
      className={`
        fixed bottom-0 left-0 w-full z-30 
        md:static md:w-80 md:h-full 
        bg-neutral-950/95 backdrop-blur-md 
        border-t md:border-t-0 md:border-r border-white/10 
        shadow-2xl flex flex-col 
        transition-[height] duration-300 ease-in-out
        ${isExpanded ? 'h-[75vh]' : 'h-14'} 
        md:h-full
      `}
    >
      {/* Mobile Header / Toggle */}
      <div 
        className="flex md:hidden items-center justify-between px-4 h-14 shrink-0 cursor-pointer hover:bg-white/5 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
         <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-white tracking-tight">Particle Lenia</h1>
            <span className="text-[10px] text-neutral-500">({creatureCount * PARTICLES_PER_CREATURE} particles)</span>
         </div>
         {isExpanded ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronUp size={16} className="text-neutral-400" />}
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-6 pt-2 md:pt-6">
        <div className="hidden md:block mb-8">
          <h1 className="text-xl font-bold text-white tracking-tight">Particle Lenia</h1>
          <p className="text-xs text-neutral-500 mt-1">
            Artificial Life Simulation
          </p>
        </div>

      <div className="flex gap-2 mb-8">
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md font-medium text-sm transition-all ${
            isPlaying
              ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-lg shadow-rose-900/20'
              : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700 hover:text-white'
          }`}
        >
          {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          {isPlaying ? 'PAUSE' : 'PLAY'}
        </button>
        <button
          onClick={onReset}
          className="p-2.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-md border border-white/5 hover:border-white/10 transition-colors"
          title="Reset Positions"
        >
          <RotateCcw size={16} />
        </button>
      </div>

      <div className="space-y-6">
        <div className="pb-5 border-b border-white/5">
            <h3 className="text-xs font-bold text-white mb-4 uppercase tracking-widest opacity-80">Population</h3>
            <SliderControl
                label="Creature Count"
                value={creatureCount}
                min={1}
                max={MAX_CREATURE_COUNT}
                step={1}
                onChange={setCreatureCount}
                tooltip={`Each creature consists of ${PARTICLES_PER_CREATURE} particles.`}
                integer
            />
            <p className="text-[10px] text-neutral-500 text-right">
              Total: <span className="text-neutral-300">{creatureCount * PARTICLES_PER_CREATURE}</span> particles
            </p>
        </div>

        <div className="pb-5 border-b border-white/5">
          <h3 className="text-xs font-bold text-white mb-4 uppercase tracking-widest opacity-80">Kernel (U)</h3>
          <SliderControl
            label="μ_k (Mean Distance)"
            value={params.mu_k}
            min={0.5}
            max={6.0}
            step={0.05}
            onChange={(v) => updateParam('mu_k', v)}
          />
          <SliderControl
            label="σ_k (Width)"
            value={params.sigma_k}
            min={0.1}
            max={3.0}
            step={0.05}
            onChange={(v) => updateParam('sigma_k', v)}
          />
          <SliderControl
            label="w_k (Height)"
            value={params.w_k}
            min={0.001}
            max={0.1}
            step={0.001}
            onChange={(v) => updateParam('w_k', v)}
          />
        </div>

        <div className="pb-5 border-b border-white/5">
          <h3 className="text-xs font-bold text-white mb-4 uppercase tracking-widest opacity-80">Growth (G)</h3>
          <SliderControl
            label="μ_g (Target Potential)"
            value={params.mu_g}
            min={0.1}
            max={1.5}
            step={0.05}
            onChange={(v) => updateParam('mu_g', v)}
          />
          <SliderControl
            label="σ_g (Tolerance)"
            value={params.sigma_g}
            min={0.01}
            max={0.5}
            step={0.01}
            onChange={(v) => updateParam('sigma_g', v)}
          />
        </div>

        <div>
          <h3 className="text-xs font-bold text-white mb-4 uppercase tracking-widest opacity-80">Forces</h3>
          <SliderControl
            label="c_rep (Repulsion)"
            value={params.c_rep}
            min={0.0}
            max={2.0}
            step={0.1}
            onChange={(v) => updateParam('c_rep', v)}
          />
        </div>

        <div className="pt-4 mt-2">
          <button 
             onClick={onRandomize}
             className="w-full py-2.5 text-[10px] uppercase tracking-wider font-semibold text-neutral-500 hover:text-neutral-300 border border-dashed border-neutral-800 hover:border-neutral-600 transition-all rounded hover:bg-neutral-900"
          >
            Randomize Parameters
          </button>
        </div>
      </div>
      
      <div className="mt-auto pt-8 text-[10px] text-neutral-600 font-medium">
        <p>Inspired by Google Research: Particle Lenia</p>
      </div>
      </div>
    </div>
  );
};