import React, { useState, useEffect } from 'react';
import { Controls } from './components/Controls';
import { SimulationCanvas } from './components/SimulationCanvas';
import { Params } from './types';
import { DEFAULT_PARAMS, DEFAULT_CREATURE_COUNT, PARTICLES_PER_CREATURE, PRESET_1, VIEW_SCALE } from './constants';
import { ZoomIn, ZoomOut } from 'lucide-react';

function App() {
  const [params, setParams] = useState<Params>(PRESET_1);
  const [creatureCount, setCreatureCount] = useState(DEFAULT_CREATURE_COUNT);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positions, setPositions] = useState<Float32Array>(new Float32Array(0));
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  
  // Theme State
  const [particleColor, setParticleColor] = useState('#e11d48'); // rose-600
  const [bgColor, setBgColor] = useState('#000000'); // black

  const initParticles = (numCreatures: number) => {
    const totalParticles = numCreatures * PARTICLES_PER_CREATURE;
    const arr = new Float32Array(totalParticles * 2);
    
    // Track centers to ensure separation
    const centers: {x: number, y: number}[] = [];
    // Minimum distance between creature centers
    const MIN_DIST = 14.0; 

    for (let c = 0; c < numCreatures; c++) {
        let cx = 0;
        let cy = 0;
        
        // Find a valid position that doesn't overlap with others
        if (numCreatures > 1) {
            let valid = false;
            let attempts = 0;
            // Try up to 50 times to find a spot
            while (!valid && attempts < 50) {
                // Spawn range [-16, 16] to keep them somewhat centered but separated
                cx = (Math.random() - 0.5) * 32;
                cy = (Math.random() - 0.5) * 32;
                
                valid = true;
                for (const existing of centers) {
                    const dx = cx - existing.x;
                    const dy = cy - existing.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < MIN_DIST) {
                        valid = false;
                        break;
                    }
                }
                attempts++;
            }
        }
        
        centers.push({x: cx, y: cy});

        // Initialize particles for this creature
        for (let i = 0; i < PARTICLES_PER_CREATURE; i++) {
             const idx = (c * PARTICLES_PER_CREATURE + i) * 2;
             
             // Random circular distribution
             // Reduced radius to 3.5 for tighter initial clusters
             const r = Math.sqrt(Math.random()) * 3.5; 
             const theta = Math.random() * 2 * Math.PI;
             
             arr[idx] = cx + r * Math.cos(theta);
             arr[idx + 1] = cy + r * Math.sin(theta);
        }
    }

    setPositions(arr);
    // Optionally reset pan on new init
    // setPan({ x: 0, y: 0 });
  };

  const handleRandomizeParams = () => {
    setParams({
      mu_k: 2.0 + Math.random() * 2.0,
      sigma_k: 0.5 + Math.random() * 1.0,
      w_k: 0.01 + Math.random() * 0.04,
      mu_g: 0.4 + Math.random() * 0.6,
      sigma_g: 0.1 + Math.random() * 0.2,
      c_rep: 0.5 + Math.random() * 1.0,
    });
  };

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev * 1.2, 5.0));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev / 1.2, 0.5));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    
    // Calculate world scale factor
    // height of element corresponds to range [-scale, scale] -> total 2*scale
    const height = e.currentTarget.clientHeight;
    const scale = VIEW_SCALE / zoom;
    const factor = (2 * scale) / height;

    const dx = -e.movementX * factor; 
    const dy = e.movementY * factor; 

    setPan(p => ({ x: p.x + dx, y: p.y + dy }));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // Re-init particles when creature count changes
  useEffect(() => {
    initParticles(creatureCount);
  }, [creatureCount]);

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden font-sans bg-black text-gray-200" style={{ backgroundColor: bgColor }}>
      <Controls
        params={params}
        setParams={setParams}
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
        onReset={() => initParticles(creatureCount)}
        onRandomize={handleRandomizeParams}
        creatureCount={creatureCount}
        setCreatureCount={setCreatureCount}
        particleColor={particleColor}
        setParticleColor={setParticleColor}
        bgColor={bgColor}
        setBgColor={setBgColor}
      />
      <main 
        className={`flex-1 relative group touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
         {positions.length > 0 && (
           <SimulationCanvas
             positions={positions}
             setPositions={setPositions}
             count={positions.length / 2} // Total particle count passed to canvas
             params={params}
             isPlaying={isPlaying}
             zoom={zoom}
             pan={pan}
             particleColor={particleColor}
             bgColor={bgColor}
           />
         )}
         
         {/* Zoom Controls */}
         <div 
           className="absolute top-4 right-4 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
           onPointerDown={(e) => e.stopPropagation()} // Prevent pan when clicking zoom
         >
            <button 
              onClick={handleZoomIn}
              className="p-2 bg-neutral-900/80 backdrop-blur shadow-lg rounded-full hover:bg-neutral-800 text-gray-200 transition-colors border border-white/10"
              title="Zoom In"
            >
              <ZoomIn size={20} />
            </button>
            <button 
              onClick={handleZoomOut}
              className="p-2 bg-neutral-900/80 backdrop-blur shadow-lg rounded-full hover:bg-neutral-800 text-gray-200 transition-colors border border-white/10"
              title="Zoom Out"
            >
              <ZoomOut size={20} />
            </button>
         </div>

         {/* Overlay Instruction if newly loaded */}
         {!isPlaying && positions.length > 0 && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none opacity-60">
              <div className="text-sm text-gray-400 mix-blend-difference">Press Play to Start</div>
            </div>
         )}

         {/* Footer Credit */}
         <div className="absolute bottom-16 left-0 w-full text-center md:w-auto md:left-auto md:right-4 md:bottom-4 text-xs text-black pointer-events-none select-none">
            Created by Shahnab
         </div>
      </main>
    </div>
  );
}

export default App;