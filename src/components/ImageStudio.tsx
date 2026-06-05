/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Settings2, 
  Trash2, 
  Zap, 
  Image as ImageIcon, 
  Copy, 
  Download, 
  Play, 
  RefreshCw, 
  Upload, 
  X,
  Layers,
  ArrowRight
} from 'lucide-react';
import { MediaItem, GenerationParams, ProviderType } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { isApiOnlyProvider, shouldTriggerRestrictedUi } from '../providers';

interface ImageStudioProps {
  activeProvider: ProviderType;
  onGenerate: (mode: 't2i' | 'i2i', params: GenerationParams) => Promise<void>;
  isGenerating: boolean;
  onLoadReference: (url: string) => void;
  lastGeneratedItem?: MediaItem;
  defaultAspect: '1:1' | '16:9' | '9:16' | '4:3';
  defaultWidth: number;
  defaultHeight: number;
}

export default function ImageStudio({
  activeProvider,
  onGenerate,
  isGenerating,
  onLoadReference,
  lastGeneratedItem,
  defaultAspect,
  defaultWidth,
  defaultHeight
}: ImageStudioProps) {
  const apiOnly = shouldTriggerRestrictedUi(activeProvider);

  // Mode selection
  const [mode, setMode] = useState<'t2i' | 'i2i'>('t2i');
  
  // Force text-to-image mode if API only provider is active
  useEffect(() => {
    if (apiOnly && mode === 'i2i') {
      setMode('t2i');
    }
  }, [activeProvider, apiOnly]);
  
  // Direct text properties
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('blurry, deformed, low quality, extra limbs, bad anatomy, bad lighting, text, watermark');
  
  // Custom image reference for I2I
  const [refImage, setRefImage] = useState<string | null>(null);
  
  // Model hyperparameters
  const [width, setWidth] = useState(defaultWidth);
  const [height, setHeight] = useState(defaultHeight);
  const [steps, setSteps] = useState(25);
  const [cfg, setCfg] = useState(7.0);
  const [denoise, setDenoise] = useState(0.65);
  const [seed, setSeed] = useState(-1);
  const [aspect, setAspect] = useState<'1:1' | '16:9' | '9:16' | '4:3'>(defaultAspect);
  const [presetModel, setPresetModel] = useState<string>('flux-schnell');
  const [batchSize, setBatchSize] = useState<number>(1);

  // Magic prompt state
  const [isExpandingPrompt, setIsExpandingPrompt] = useState(false);

  // Synchronize when global default settings are updated
  useEffect(() => {
    setAspect(defaultAspect);
    setWidth(defaultWidth);
    setHeight(defaultHeight);
  }, [defaultAspect, defaultWidth, defaultHeight]);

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

  // Multi-ref and instant options config
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Sync aspect ratio slider handles
  useEffect(() => {
    if (aspect === '1:1') {
      setWidth(1024);
      setHeight(1024);
    } else if (aspect === '16:9') {
      setWidth(1216);
      setHeight(688);
    } else if (aspect === '9:16') {
      setWidth(688);
      setHeight(1216);
    } else if (aspect === '4:3') {
      setWidth(1024);
      setHeight(768);
    }
  }, [aspect]);

  // Hook command listeners for CMD + Enter shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        if (!isGenerating && prompt.trim()) {
          triggerGeneration();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prompt, mode, refImage, width, height, steps, cfg, denoise, seed, isGenerating]);

  // Handle uploaded resource base64 scaling
  const handleRefFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setRefImage(event.target.result as string);
          setMode('i2i'); // auto switch mode
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerGeneration = async () => {
    if (!prompt.trim() || isGenerating) return;

    const computedSeed = seed === -1 ? Math.floor(Math.random() * 1000000000) : seed;
    
    await onGenerate(mode, {
      prompt,
      negativePrompt,
      width,
      height,
      steps,
      cfg,
      denoise: mode === 'i2i' ? denoise : 1.0,
      seed: computedSeed,
      initImage: mode === 'i2i' ? (refImage || undefined) : undefined,
      presetModel,
      batchSize
    });
  };

  // Triggers variation based on last generated history frame
  const triggerInstantVariation = async () => {
    if (!lastGeneratedItem || isGenerating) return;
    
    setPrompt(lastGeneratedItem.prompt);
    setMode('i2i');
    setRefImage(lastGeneratedItem.url);
    setDenoise(0.5); // moderate variation denoise
    
    await onGenerate('i2i', {
      prompt: lastGeneratedItem.prompt,
      negativePrompt: lastGeneratedItem.negativePrompt,
      width: lastGeneratedItem.params?.width || 1024,
      height: lastGeneratedItem.params?.height || 1024,
      steps: lastGeneratedItem.params?.steps || 25,
      cfg: lastGeneratedItem.params?.cfg || 7.0,
      denoise: 0.5,
      seed: Math.floor(Math.random() * 1000000000),
      initImage: lastGeneratedItem.url
    });
  };

  return (
    <div id="image_studio_root" className="canvas-area flex flex-col h-full relative">
      
      {/* Prime centered design workbench */}
      <div className="flex-1 flex flex-col justify-center items-center py-8 px-4 max-w-4xl w-full mx-auto space-y-8 select-none">
        
        {/* Grok prompt control center */}
        <div className="w-full relative glass rounded-3xl shadow-2xl transition-all p-6">
          
          {/* Top category selectors */}
          <div className="flex justify-between items-center mb-4">
            {apiOnly ? (
              <div className="flex items-center space-x-2 px-3 py-1 bg-[#00f0ff]/10 border border-[#00f0ff]/20 rounded-xl">
                <Sparkles className="w-3.5 h-3.5 text-[#00f0ff] animate-pulse" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#00f0ff]">
                  API-Only Generation Flow Active
                </span>
              </div>
            ) : (
              <div className="flex space-x-1 bg-black/45 p-1 rounded-xl border border-white/5">
                <button
                  onClick={() => setMode('t2i')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 ${mode === 't2i' ? 'bg-[#00f0ff]/15 text-[#00f0ff] shadow-sm' : 'text-gray-400 hover:text-white'}`}
                >
                  Text-to-Image
                </button>
                <button
                  onClick={() => setMode('i2i')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 ${mode === 'i2i' ? 'bg-[#00f0ff]/15 text-[#00f0ff] shadow-sm' : 'text-gray-400 hover:text-white'}`}
                >
                  Image-to-Image
                </button>
              </div>
            )}

            <div className="flex items-center space-x-2">
              <span className="text-[10px] text-gray-500 font-medium">Provider:</span>
              <span className="text-[10px] text-[#00f0ff] font-bold tracking-wider uppercase bg-[#00f0ff]/10 border border-[#00f0ff]/20 px-2.5 py-1 rounded-md">
                {activeProvider}
              </span>
            </div>
          </div>

          {/* Prime Input Prompt Form */}
          <div className="relative pb-10">
            <textarea
              className="w-full h-32 bg-transparent text-white placeholder-gray-500 text-sm md:text-base border-0 focus:ring-0 focus:outline-none resize-none font-sans leading-relaxed pt-2"
              placeholder="What are we imagining today, Director? Describe the lighting, style, detail, mood..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            
            {/* Magic Prompt trigger overlay */}
            <div className="absolute bottom-1.5 left-2">
              <button
                type="button"
                onClick={handleMagicPrompt}
                disabled={isExpandingPrompt || !prompt.trim()}
                className="px-3 py-1.5 text-[10px] sm:text-xs font-semibold bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/20 rounded-lg flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:hover:bg-[#00f0ff]/10 select-none"
                title="Expand simple input into detailed cinematic prompt"
              >
                {isExpandingPrompt ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Expanding...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Magic Prompt</span>
                  </>
                )}
              </button>
            </div>

            {/* Keyboard hint bottom overlay */}
            <div className="absolute bottom-1.5 right-2 hidden sm:flex items-center space-x-1.5 text-[10px] text-gray-500">
              <kbd className="px-1.5 py-0.5 bg-white/5 border border-white/10 rounded font-mono">⌘</kbd>
              <span>+</span>
              <kbd className="px-1.5 py-0.5 bg-white/5 border border-white/10 rounded font-mono">Enter</kbd>
              <span className="text-gray-600">to render</span>
            </div>
          </div>

          {/* Sub-inputs panel for reference images (I2I) */}
          <AnimatePresence>
            {mode === 'i2i' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden border-t border-white/5 mt-4 pt-4"
              >
                <div className="flex items-center space-x-4">
                  {!refImage ? (
                    <label className="flex flex-col items-center justify-center w-28 h-28 border-2 border-dashed border-white/10 hover:border-[#00f0ff]/35 rounded-2xl bg-black/40 cursor-pointer transition-all">
                      <Upload className="w-5 h-5 text-gray-400 mb-1" />
                      <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider text-center px-1">Drop / Load Ref</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleRefFileUpload} 
                        className="hidden" 
                      />
                    </label>
                  ) : (
                    <div className="relative w-28 h-28 rounded-2xl border border-[#00f0ff]/30 overflow-hidden group">
                      <img 
                        src={refImage} 
                        alt="Reference model" 
                        className="w-full h-full object-cover" 
                      />
                      <button
                        onClick={() => setRefImage(null)}
                        className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-black rounded-md text-gray-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex-1 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400 font-semibold uppercase tracking-wider text-[10px]">Reference Influence (Denoise):</span>
                      <span className="font-mono text-[#00f0ff] font-bold">{Math.round((1 - denoise) * 100)}%</span>
                    </div>
                    <input 
                      type="range"
                      min="0.1"
                      max="0.95"
                      step="0.05"
                      value={denoise}
                      onChange={(e) => setDenoise(Number(e.target.value))}
                      className="w-full accent-[#00f0ff]"
                    />
                    <p className="text-[10px] text-gray-500 leading-relaxed">
                      Higher percentage preserves your base structure, less yields creative mutations.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Quick-select layouts bar */}
          <div className="flex flex-wrap items-center justify-between border-t border-white/5 mt-4 pt-4 space-y-2 sm:space-y-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mr-2">Aspect:</span>
              {(['1:1', '16:9', '9:16', '4:3'] as const).map((asp) => (
                <button
                  key={asp}
                  onClick={() => setAspect(asp)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${aspect === asp ? 'bg-white/10 text-[#00f0ff] border border-white/5' : 'text-gray-400 hover:text-white'}`}
                >
                  {asp}
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className={`p-2 rounded-xl border transition-all ${showAdvanced ? 'bg-[#00f0ff]/5 border-[#00f0ff]/30 text-[#00f0ff]' : 'border-white/5 text-gray-400 hover:text-white hover:bg-white/5'}`}
                title="Advanced Parameters"
              >
                <Settings2 className="w-4 h-4" />
              </button>

              <button
                onClick={triggerGeneration}
                disabled={!prompt.trim() || isGenerating}
                className="px-6 py-2 bg-[#00f0ff] text-[#0a0a0f] font-bold rounded-xl text-xs flex items-center space-x-2 glow-cyan hover:opacity-90 disabled:opacity-30 disabled:hover:opacity-30 transition-all font-sans cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                    <span>Rendering...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 fill-[#0a0a0f]" />
                    <span>Forge Concept</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Advanced Parameters overlay block */}
        <AnimatePresence>
          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, y: -15, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -15, height: 0 }}
              className="w-full overflow-hidden"
            >
              {apiOnly ? (
                <div className="glass rounded-2xl p-5 text-center text-gray-400 border border-white/5 shadow-inner">
                  <p className="font-sans leading-relaxed text-xs">
                    ⚙️ <span className="font-semibold text-gray-100 uppercase tracking-widest text-[10px] text-[#00f0ff]">{activeProvider.toUpperCase()} Mode Active:</span> Your raw uncensored model pipeline is controlled directly by your cloud key to prioritize absolute maximum native API speeds and freedom.
                  </p>
                </div>
              ) : (
                <div className="glass rounded-2xl p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  
                  <div className="space-y-1.5 col-span-2">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">Model Selection (Base Preset):</label>
                    <select
                      value={presetModel}
                      onChange={(e) => setPresetModel(e.target.value)}
                      className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-[#00f0ff]/40 text-xs"
                    >
                      <option value="flux-schnell">FLUX.1 Schnell (Default Speed/Quality)</option>
                      <option value="flux-dev">FLUX.1 Dev (Ultra Realism)</option>
                      <option value="sdxl">Stable Diffusion XL (Cinematic)</option>
                      <option value="playground-v2.5">Playground v2.5 (Aesthetic)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">Batch Parallel Rend:</label>
                    <select
                      value={batchSize}
                      onChange={(e) => setBatchSize(Number(e.target.value))}
                      className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-[#00f0ff]/40 text-xs"
                    >
                      <option value={1}>1 Image (Rapid)</option>
                      <option value={2}>2 Images (Grid)</option>
                      <option value={4}>4 Images (Matrix)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 col-span-2">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">Negative Prompt:</label>
                    <input 
                      type="text" 
                      value={negativePrompt} 
                      onChange={(e) => setNegativePrompt(e.target.value)}
                      className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-[#00f0ff]/40 text-xs text-left"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">Generation Steps:</label>
                    <input 
                      type="number" 
                      min="1" 
                      max="60" 
                      value={steps} 
                      onChange={(e) => setSteps(Number(e.target.value))}
                      className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-[#00f0ff]/40 font-mono text-center"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">CFG Classifier:</label>
                    <input 
                      type="number" 
                      step="0.5" 
                      min="1" 
                      max="20" 
                      value={cfg} 
                      onChange={(e) => setCfg(Number(e.target.value))}
                      className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-[#00f0ff]/40 font-mono text-center"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">Forced Seed:</label>
                    <input 
                      type="number" 
                      placeholder="-1 (Randomized)" 
                      value={seed === -1 ? '' : seed} 
                      onChange={(e) => setSeed(e.target.value === '' ? -1 : Number(e.target.value))}
                      className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-[#00f0ff]/40 font-mono text-center"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-gray-500 font-semibold uppercase tracking-wider text-[10px] block">Canvas Resolution:</label>
                    <div className="text-gray-300 font-mono bg-black/45 border border-white/5 rounded-lg py-1.5 text-center">
                      {width} × {height} px
                    </div>
                  </div>

                  <div className="col-span-2 flex items-end">
                    <p className="text-[10px] text-gray-500 leading-normal text-left">
                      Tip: Leaving the seed path empty (-1) invokes automatic API backend model randomization routines for varied creations on each run.
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic Quick Variations for the last generated asset */}
        {lastGeneratedItem && !apiOnly && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full glass rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between space-y-3 sm:space-y-0"
          >
            <div className="flex items-center space-x-3.5">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-white/10 bg-black">
                <img src={lastGeneratedItem.url} alt="last" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <div className="text-left">
                <h4 className="text-xs font-semibold text-gray-200 uppercase tracking-widest text-[10px]">Ready for Mutations</h4>
                <p className="text-[11px] text-gray-400 line-clamp-1 max-w-[200px] md:max-w-md">{lastGeneratedItem.prompt}</p>
              </div>
            </div>

            <button
              onClick={triggerInstantVariation}
              disabled={isGenerating}
              className="px-4 py-1.5 border border-[#00f0ff]/35 hover:bg-[#00f0ff]/10 text-[#00f0ff] rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all shadow-md active:scale-[0.98]"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Instant Variation (0.50 Denoise)</span>
            </button>
          </motion.div>
        )}

      </div>
    </div>
  );
}
