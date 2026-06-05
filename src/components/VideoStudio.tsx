/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Video, 
  Sparkles, 
  Upload, 
  X, 
  RefreshCw, 
  Sliders, 
  Film, 
  Play, 
  Tv 
} from 'lucide-react';
import { MediaItem, GenerationParams, ProviderType } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface VideoStudioProps {
  activeProvider: ProviderType;
  onGenerate: (mode: 't2v' | 'i2v', params: GenerationParams) => Promise<void>;
  isGenerating: boolean;
}

export default function VideoStudio({
  activeProvider,
  onGenerate,
  isGenerating
}: VideoStudioProps) {
  const [mode, setMode] = useState<'t2v' | 'i2v'>('t2v');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('low frame rate, blurry, unstable camera, static images, deformed');
  
  // Base reference frame for I2V
  const [refFrame, setRefFrame] = useState<string | null>(null);
  
  // Video-specific dimensions and duration sliders
  const [motionStrength, setMotionStrength] = useState(0.7);
  const [framesCount, setFramesCount] = useState(16);
  const [steps, setSteps] = useState(25);
  const [cfg, setCfg] = useState(6.0);

  // Magic prompt state
  const [isExpandingPrompt, setIsExpandingPrompt] = useState(false);

  const handleMagicPrompt = async () => {
    if (!prompt.trim() || isExpandingPrompt) return;
    setIsExpandingPrompt(true);
    try {
      const res = await fetch('/api/magic-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      });
      if (!res.ok) throw new Error('API expansion failure');
      const data = await res.json();
      if (data.expandedPrompt) {
        setPrompt(data.expandedPrompt);
      }
    } catch (err) {
      console.error("Magic Prompt expansion failed:", err);
    } finally {
      setIsExpandingPrompt(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setRefFrame(event.target.result as string);
          setMode('i2v'); // autoswitch
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerVideoGeneration = async () => {
    if (!prompt.trim() || isGenerating) return;

    await onGenerate(mode, {
      prompt,
      negativePrompt,
      width: 832,  // Wan 2.1 Video standards
      height: 480, // Wan 2.1 Video standards
      steps,
      cfg,
      denoise: motionStrength, // denoise translates directly to motion influence strength
      seed: Math.floor(Math.random() * 1000000000),
      initImage: mode === 'i2v' ? (refFrame || undefined) : undefined,
      duration: framesCount // maps count Batch_size
    });
  };

  return (
    <div id="video_studio_root" className="grid grid-cols-1 lg:grid-cols-4 gap-6 p-4 h-full">
      {/* Prime video workbench preview container */}
      <div className="lg:col-span-3 flex flex-col glass rounded-2xl overflow-hidden min-h-[450px]">
        
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between border-b border-white/5 p-4 bg-[#0a0a0f]">
          <div className="flex items-center space-x-2">
            <Tv className="w-4 h-4 text-[#00f0ff]" />
            <h2 className="text-xs font-semibold text-white uppercase font-sans tracking-widest text-left">
              Cinematic Framing Workspace
            </h2>
          </div>

          <div className="flex gap-1.5 bg-black/45 p-1 rounded-xl border border-white/5">
            <button
              onClick={() => setMode('t2v')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer ${mode === 't2v' ? 'bg-[#00f0ff]/15 text-[#00f0ff]' : 'text-gray-400 hover:text-white'}`}
            >
              Text-to-Video
            </button>
            <button
              onClick={() => setMode('i2v')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer ${mode === 'i2v' ? 'bg-[#00f0ff]/15 text-[#00f0ff]' : 'text-gray-400 hover:text-white'}`}
            >
              Image-to-Video
            </button>
          </div>
        </div>

        {/* Framing Canvas Port */}
        <div className="flex-1 flex flex-col justify-center items-center py-10 px-4 canvas-area relative">
          
          <AnimatePresence mode="wait">
            {mode === 'i2v' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="mb-6 z-10"
              >
                {!refFrame ? (
                  <label className="flex flex-col items-center justify-center w-64 h-40 border-2 border-dashed border-white/10 hover:border-[#00f0ff]/30 rounded-2xl bg-black/30 cursor-pointer transition-all p-4 text-center">
                    <Upload className="w-7 h-7 text-gray-500 mb-2" />
                    <span className="text-xs text-gray-300 font-semibold uppercase tracking-wider">Upload Reference Keyframe</span>
                    <span className="text-[10px] text-gray-500 mt-1">This photo defines the starting scene of your video</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleFileUpload} 
                      className="hidden" 
                    />
                  </label>
                ) : (
                  <div className="relative w-64 h-40 rounded-2xl border border-[#00f0ff]/30 overflow-hidden group shadow-xl">
                    <img src={refFrame} alt="Frame core target" className="w-full h-full object-cover" />
                    <button
                      onClick={() => setRefFrame(null)}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black rounded-lg text-gray-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all z-20"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 text-center">
                      <span className="text-[9px] text-[#00f0ff] uppercase tracking-wide font-mono font-bold">Image-To-Video Seed Frame</span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Central cinematic text prompt container */}
          <div className="w-full max-w-xl text-center space-y-4">
            <div className="flex h-12 w-12 rounded-full border border-white/5 bg-white/[0.02] items-center justify-center mx-auto shadow-md mb-2">
              <Film className="w-5 h-5 text-[#00f0ff]" />
            </div>
            
            <h3 className="text-sm font-semibold text-gray-200 uppercase tracking-widest">
              {mode === 't2v' ? 'Animate from Scratch' : 'Interpolate Sequence'}
            </h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
              Describe the camera motion, environment depth, pans, dollies, zoom factors, and dynamic cinematic actions.
            </p>
          </div>
        </div>
      </div>

      {/* Video settings side shelf */}
      <div className="glass rounded-2xl p-4 flex flex-col justify-between overflow-y-auto max-h-[85vh] lg:max-h-full">
        <div className="space-y-6">
          <div className="flex items-center space-x-2 pb-3 border-b border-white/5">
            <Sliders className="w-4 h-4 text-[#00f0ff]" />
            <h3 className="text-xs font-semibold text-white uppercase font-sans tracking-wider">Cinematic Controls</h3>
          </div>

          {/* Duration Slider */}
          <div className="space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between items-center">
              <span className="text-gray-400 font-sans">Sequence Frames:</span>
              <span className="font-bold text-[#00f0ff]">{framesCount} frames</span>
            </div>
            <input 
              type="range"
              min="8"
              max="48"
              step="4"
              value={framesCount}
              onChange={(e) => setFramesCount(Number(e.target.value))}
              className="w-full accent-[#00f0ff] cursor-pointer"
            />
            <p className="text-[10px] text-gray-400 font-sans text-left leading-normal">
              Corresponds to final video footage duration. Suggested local default is 16 frames.
            </p>
          </div>

          {/* Motion Strength / Denoise influence */}
          <div className="space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between items-center">
              <span className="text-gray-400 font-sans">Motion Strength:</span>
              <span className="font-bold text-[#00f0ff]">{motionStrength}</span>
            </div>
            <input 
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={motionStrength}
              onChange={(e) => setMotionStrength(Number(e.target.value))}
              className="w-full accent-[#00f0ff] cursor-pointer"
            />
          </div>

          <span className="block border-t border-white/5"></span>

          {/* Prompt Entry */}
          <div className="space-y-2 text-left">
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">Cinematic Prompt:</label>
            <div className="relative pb-10 bg-black/40 border border-white/10 rounded-xl overflow-hidden focus-within:border-[#00f0ff]/50 transition-all p-1">
              <textarea
                className="w-full h-24 p-2 bg-transparent border-0 text-xs text-white placeholder-gray-500 focus:outline-none focus:ring-0 transition-all font-sans resize-none text-left"
                placeholder="e.g. 'cinematic close up of a majestic dragon flying over burning lava mountain, dramatic sparks, slow motion cinematic, wan 2.1 rendering'"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
              
              {/* Magic Prompt trigger overlay */}
              <div className="absolute bottom-1.5 left-2 z-10">
                <button
                  type="button"
                  onClick={handleMagicPrompt}
                  disabled={isExpandingPrompt || !prompt.trim()}
                  className="px-2.5 py-1 text-[10px] font-semibold bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/20 rounded-lg flex items-center space-x-1 transition-all cursor-pointer disabled:opacity-40 disabled:hover:bg-[#00f0ff]/10 select-none"
                  title="Expand simple input into detailed cinematic prompt"
                >
                  {isExpandingPrompt ? (
                    <>
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                      <span>Expanding...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Magic Prompt</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-left">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider">Negative Prompt:</label>
            <textarea
              className="w-full h-16 p-2 bg-black/40 border border-white/5 rounded-xl text-[11px] text-gray-400 placeholder-gray-600 focus:outline-none focus:border-[#00f0ff]/30 transition-all font-sans resize-none text-left"
              placeholder="e.g. duplicate, artifact, blurry"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
            />
          </div>
        </div>

        {/* Generate Button block */}
        <div className="pt-4 mt-4 border-t border-white/5 space-y-3">
          <button
            onClick={triggerVideoGeneration}
            disabled={!prompt.trim() || isGenerating}
            className="w-full py-3 bg-[#00f0ff] text-[#0a0a0f] font-bold rounded-xl text-xs flex justify-center items-center space-x-2 glow-cyan hover:opacity-90 disabled:opacity-30 disabled:hover:opacity-30 transition-all cursor-pointer active:scale-[0.98]"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Compiling Frames...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-[#0a0a0f] text-[#0a0a0f]" />
                <span>Render Cinematic Footage</span>
              </>
            )}
          </button>
          
          <div className="text-[10px] text-center text-gray-500">
            Active Video Engine: <span className="text-[#00f0ff] uppercase">{activeProvider}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
