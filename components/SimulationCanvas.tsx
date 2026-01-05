import React, { useEffect, useRef, useCallback } from 'react';
import { Params } from '../types';
import { stepPhysicsOptimized } from '../services/particleLenia';
import { DT, VIEW_SCALE } from '../constants';

interface SimulationCanvasProps {
  positions: Float32Array;
  setPositions: (p: Float32Array) => void;
  count: number;
  params: Params;
  isPlaying: boolean;
  zoom: number;
  pan: { x: number; y: number };
}

// --- Shaders ---

const VS_SOURCE = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FS_FIELD_SOURCE = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform vec2 u_resolution;
uniform float u_scale;
uniform vec2 u_pan; // Pan offset in world coordinates
uniform sampler2D u_particleTex; // Data texture containing particle positions
uniform int u_count;

struct Params {
  float mu_k;
  float sigma_k;
  float w_k;
  float mu_g;
  float sigma_g;
  float c_rep;
};
uniform Params u_params;

in vec2 v_uv;

out vec4 outColor;

float peak_f(float x, float mu, float sigma, float a) {
    float v = (x - mu) / sigma;
    return a * exp(-(v * v));
}

float getEnergy(vec2 uv) {
    // Calculate world position for this pixel
    // Start with centered scale
    vec2 pos = (uv - 0.5) * 2.0 * u_scale;
    float aspect = u_resolution.x / u_resolution.y;
    pos.x *= aspect;
    
    // Apply pan offset
    pos += u_pan;

    float U = 0.0;
    float R = 0.0;
    
    // Iterate using texture fetches
    for(int i = 0; i < u_count; i++) {
        vec2 p = texelFetch(u_particleTex, ivec2(i, 0), 0).xy;
        
        vec2 d_vec = pos - p;
        float d_sq = dot(d_vec, d_vec);
        float d = sqrt(d_sq);
        
        U += peak_f(d, u_params.mu_k, u_params.sigma_k, u_params.w_k);
        
        if(d < 1.0) {
           float val = 1.0 - d;
           R += 0.5 * u_params.c_rep * val * val;
        }
    }
    
    float G = peak_f(U, u_params.mu_g, u_params.sigma_g, 1.0);
    return R - G;
}

vec3 colormapRdGy(float t) {
    vec3 c0 = vec3(0.40, 0.00, 0.12); // Dark Red
    vec3 c1 = vec3(0.96, 0.57, 0.47); // Light Red
    vec3 c2 = vec3(1.00, 1.00, 1.00); // White
    vec3 c3 = vec3(0.60, 0.60, 0.60); // Light Grey
    vec3 c4 = vec3(0.10, 0.10, 0.10); // Dark Grey
    
    if(t < 0.25) return mix(c0, c1, t * 4.0);
    if(t < 0.50) return mix(c1, c2, (t - 0.25) * 4.0);
    if(t < 0.75) return mix(c2, c3, (t - 0.50) * 4.0);
    return mix(c3, c4, (t - 0.75) * 4.0);
}

void main() {
    float val = getEnergy(v_uv);
    
    vec2 pixel = 1.0 / u_resolution;
    float val_right = getEnergy(v_uv + vec2(pixel.x, 0.0));
    float val_up    = getEnergy(v_uv + vec2(0.0, pixel.y));
    
    float dx = (val - val_right) * 10.0;
    float dy = (val - val_up) * 10.0;
    
    vec3 normal = normalize(vec3(dx, dy, 0.1)); 
    vec3 lightDir = normalize(vec3(-1.0, 1.0, 0.5)); 
    
    float diff = max(dot(normal, lightDir), 0.0);
    
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 reflectDir = reflect(-lightDir, normal);
    float spec = pow(max(dot(viewDir, reflectDir), 0.0), 16.0);
    
    float vmin = -0.7;
    float vmax = 0.5;
    float t = clamp((val - vmin) / (vmax - vmin), 0.0, 1.0);
    
    vec3 baseColor = colormapRdGy(t);
    vec3 col = baseColor * (0.6 + 0.4 * diff) + vec3(0.3) * spec;
    
    outColor = vec4(col, 1.0);
}
`;

const VS_POINT_SOURCE = `#version 300 es
in vec2 a_position;
uniform vec2 u_resolution;
uniform float u_scale;
uniform vec2 u_pan;

void main() {
    float aspect = u_resolution.x / u_resolution.y;
    // Adjust position by pan before scaling
    vec2 clip = (a_position - u_pan) / u_scale;
    clip.x /= aspect;
    gl_Position = vec4(clip, 0.0, 1.0);
    gl_PointSize = 5.0; 
}
`;

const FS_POINT_SOURCE = `#version 300 es
precision highp float;
out vec4 outColor;
void main() {
    vec2 coord = gl_PointCoord - vec2(0.5);
    float dist = length(coord);
    if(dist > 0.5) discard;
    
    if(dist > 0.3) 
        outColor = vec4(0.1, 0.1, 0.1, 1.0); 
    else
        outColor = vec4(1.0, 1.0, 1.0, 1.0);
}
`;

export const SimulationCanvas: React.FC<SimulationCanvasProps> = ({
  positions,
  setPositions,
  count,
  params,
  isPlaying,
  zoom,
  pan,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const requestRef = useRef<number>();
  
  // Buffers for simulation (Double Buffering)
  const bufferARef = useRef<Float32Array>(new Float32Array(0));
  const bufferBRef = useRef<Float32Array>(new Float32Array(0));
  const uBufferRef = useRef<Float32Array>(new Float32Array(0));
  const activeBufferRef = useRef<Float32Array>(positions); // Points to the currently valid data

  // WebGL Resources
  const programsRef = useRef<{field: WebGLProgram, point: WebGLProgram} | null>(null);
  const particleTextureRef = useRef<WebGLTexture | null>(null);
  const quadBufferRef = useRef<WebGLBuffer | null>(null);
  const pointBufferRef = useRef<WebGLBuffer | null>(null);

  // Initialize buffers when positions prop changes (Reset/Init)
  useEffect(() => {
    // We assume 'positions' prop is the source of truth when not playing or when reset
    if (bufferARef.current.length !== positions.length) {
        bufferARef.current = new Float32Array(positions.length);
        bufferBRef.current = new Float32Array(positions.length);
        uBufferRef.current = new Float32Array(count);
    }
    // Copy initial state to Buffer A
    bufferARef.current.set(positions);
    activeBufferRef.current = bufferARef.current;

    // Trigger one draw if not playing
    if (!isPlaying) {
        requestAnimationFrame(draw);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, count]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) {
      console.error("WebGL2 not supported");
      return;
    }
    glRef.current = gl;

    if (!gl.getExtension("EXT_color_buffer_float")) {
       console.warn("EXT_color_buffer_float not supported.");
    }

    const createProgram = (vsSrc: string, fsSrc: string) => {
      const vs = gl.createShader(gl.VERTEX_SHADER)!;
      gl.shaderSource(vs, vsSrc);
      gl.compileShader(vs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
        console.error('VS Error:', gl.getShaderInfoLog(vs));
        return null;
      }

      const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
        console.error('FS Error:', gl.getShaderInfoLog(fs));
        return null;
      }

      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      return prog;
    };

    const fieldProg = createProgram(VS_SOURCE, FS_FIELD_SOURCE);
    const pointProg = createProgram(VS_POINT_SOURCE, FS_POINT_SOURCE);

    if (fieldProg && pointProg) {
      programsRef.current = { field: fieldProg, point: pointProg };
    }

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    particleTextureRef.current = tex;

    // Init persistent buffers
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    quadBufferRef.current = qb;

    const pb = gl.createBuffer();
    pointBufferRef.current = pb;

    return () => {
        // Cleanup if component unmounts
        if (glRef.current) {
            glRef.current.deleteBuffer(qb);
            glRef.current.deleteBuffer(pb);
            glRef.current.deleteTexture(tex);
        }
    }
  }, []);

  const draw = useCallback(() => {
    const gl = glRef.current;
    const programs = programsRef.current;
    if (!gl || !programs) return;

    const width = gl.canvas.width;
    const height = gl.canvas.height;
    gl.viewport(0, 0, width, height);
    
    const currentPositions = activeBufferRef.current;
    if (!currentPositions || currentPositions.length === 0) return;

    const currentScale = VIEW_SCALE / zoom;

    // --- Pass 1: Draw Field ---
    gl.useProgram(programs.field);

    if (particleTextureRef.current) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, particleTextureRef.current);
        gl.texImage2D(
            gl.TEXTURE_2D, 
            0, 
            gl.RG32F, 
            count, 
            1, 
            0, 
            gl.RG, 
            gl.FLOAT, 
            currentPositions
        );
        const uTex = gl.getUniformLocation(programs.field, 'u_particleTex');
        gl.uniform1i(uTex, 0);
    }

    const uRes = gl.getUniformLocation(programs.field, 'u_resolution');
    const uScale = gl.getUniformLocation(programs.field, 'u_scale');
    const uPan = gl.getUniformLocation(programs.field, 'u_pan');
    const uCount = gl.getUniformLocation(programs.field, 'u_count');
    
    gl.uniform2f(uRes, width, height);
    gl.uniform1f(uScale, currentScale);
    gl.uniform2f(uPan, pan.x, pan.y);
    gl.uniform1i(uCount, count);
    
    gl.uniform1f(gl.getUniformLocation(programs.field, 'u_params.mu_k'), params.mu_k);
    gl.uniform1f(gl.getUniformLocation(programs.field, 'u_params.sigma_k'), params.sigma_k);
    gl.uniform1f(gl.getUniformLocation(programs.field, 'u_params.w_k'), params.w_k);
    gl.uniform1f(gl.getUniformLocation(programs.field, 'u_params.mu_g'), params.mu_g);
    gl.uniform1f(gl.getUniformLocation(programs.field, 'u_params.sigma_g'), params.sigma_g);
    gl.uniform1f(gl.getUniformLocation(programs.field, 'u_params.c_rep'), params.c_rep);

    const aPos = gl.getAttribLocation(programs.field, 'a_position');
    gl.enableVertexAttribArray(aPos);
    
    // Use the persistent quad buffer
    if (quadBufferRef.current) {
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBufferRef.current);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // --- Pass 2: Draw Particles (Points) ---
    gl.useProgram(programs.point);
    
    gl.uniform2f(gl.getUniformLocation(programs.point, 'u_resolution'), width, height);
    gl.uniform1f(gl.getUniformLocation(programs.point, 'u_scale'), currentScale);
    gl.uniform2f(gl.getUniformLocation(programs.point, 'u_pan'), pan.x, pan.y);

    const aPosP = gl.getAttribLocation(programs.point, 'a_position');
    gl.enableVertexAttribArray(aPosP);
    
    // Update and use persistent point buffer
    if (pointBufferRef.current) {
        gl.bindBuffer(gl.ARRAY_BUFFER, pointBufferRef.current);
        gl.bufferData(gl.ARRAY_BUFFER, currentPositions, gl.STREAM_DRAW);
        gl.vertexAttribPointer(aPosP, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, count);
    }

  }, [count, params, zoom, pan]);

  const loop = useCallback(() => {
    if (!isPlaying) return;
    
    // Determine input and output buffers
    const inputBuffer = activeBufferRef.current;
    const outputBuffer = inputBuffer === bufferARef.current ? bufferBRef.current : bufferARef.current;

    stepPhysicsOptimized(inputBuffer, outputBuffer, uBufferRef.current, count, params, DT);
    
    // Swap
    activeBufferRef.current = outputBuffer;

    draw();
    requestRef.current = requestAnimationFrame(loop);
  }, [isPlaying, count, params, draw]);

  useEffect(() => {
    if (isPlaying) {
      requestRef.current = requestAnimationFrame(loop);
    } else {
      // Sync the internal simulation state back to the parent React state when pausing
      const currentData = activeBufferRef.current;
      if (currentData && currentData.length > 0) {
        setPositions(new Float32Array(currentData));
      }
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isPlaying, loop, setPositions]);

  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const parent = canvas?.parentElement;
      if (canvas && parent) {
        const dpr = window.devicePixelRatio || 1;
        const targetDpr = Math.min(dpr, 1.5); 
        const rect = parent.getBoundingClientRect();
        canvas.width = rect.width * targetDpr;
        canvas.height = rect.height * targetDpr;
        canvas.style.width = `${rect.width}px`;
        canvas.style.height = `${rect.height}px`;
        draw();
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [draw]);

  return (
    <div className="flex-1 h-full w-full bg-black relative overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="absolute bottom-4 left-4 pointer-events-none select-none text-slate-800/60 font-medium">
         <p className="text-xs font-mono">
           {count} Particles | Range: ±{(VIEW_SCALE/zoom).toFixed(1)} | Pan: {pan.x.toFixed(1)},{pan.y.toFixed(1)}
         </p>
      </div>
    </div>
  );
};