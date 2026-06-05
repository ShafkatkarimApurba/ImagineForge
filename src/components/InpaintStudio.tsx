/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Paintbrush, 
  Eraser, 
  Trash2, 
  Play, 
  Image as ImageIcon, 
  ChevronRight, 
  Sparkles, 
  Sliders, 
  Upload, 
  Check, 
  X,
  RefreshCw
} from 'lucide-react';
import { MediaItem, GenerationParams, ProviderType, GenerationProgress } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface InpaintStudioProps {
  gallery: MediaItem[];
  activeProvider: ProviderType;
  onGenerate: (mode: 'inpaint', params: GenerationParams) => Promise<void>;
  isGenerating: boolean;
  progress: GenerationProgress;
  onAddToGallery: (item: MediaItem) => void;
}

export default function InpaintStudio({
  gallery,
  activeProvider,
  onGenerate,
  isGenerating,
  progress,
  onAddToGallery
}: InpaintStudioProps) {
  // UI states
  const [baseImage, setBaseImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('blurry, weird boundaries, glowing edges, bad quality, text, watermark');
  const [brushSize, setBrushSize] = useState(24);
  const [isEraser, setIsEraser] = useState(false);
  const [denoise, setDenoise] = useState(0.7);
  const [steps, setSteps] = useState(25);
  const [cfg, setCfg] = useState(7.0);

  // Drawing refs
  const containerRef = useRef<HTMLDivElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

  // Gallery drawer state for base image selection
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [dims, setDims] = useState({ width: 768, height: 768 });

  // Handle local image file load
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setBaseImage(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Adjust dimensions and redraw canvas on image change
  useEffect(() => {
    if (!baseImage) return;

    const img = new Image();
    img.src = baseImage;
    img.onload = () => {
      // Scale to fit screen elegantly or use natural aspect ratios
      const maxCanvasWidth = Math.min(containerRef.current?.clientWidth || 600, 768);
      const scale = Math.min(maxCanvasWidth / img.width, 512 / img.height);
      const drawW = Math.round(img.width * (scale > 1 ? 1 : scale));
      const drawH = Math.round(img.height * (scale > 1 ? 1 : scale));

      setDims({ width: drawW, height: drawH });

      // Draw background reference
      const baseCanvas = baseCanvasRef.current;
      if (baseCanvas) {
        baseCanvas.width = drawW;
        baseCanvas.height = drawH;
        const ctx = baseCanvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, drawW, drawH);
        }
      }

      // Initialize mask canvas overlays
      const maskCanvas = maskCanvasRef.current;
      if (maskCanvas) {
        maskCanvas.width = drawW;
        maskCanvas.height = drawH;
        const ctx = maskCanvas.getContext('2d');
        if (ctx) {
          // Keep prior mask contents or start clean
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }
      }
    };
  }, [baseImage]);

  // Drawing mouse handlers for mask region creation
  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return null;
    const rect = maskCanvas.getBoundingClientRect();
    
    // Support mouse or touch layouts
    let clientX = 0;
    let clientY = 0;
    if ('touches' in e) {
      if (e.touches.length === 0) return null;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    return {
      x: ((clientX - rect.left) / rect.width) * maskCanvas.width,
      y: ((clientY - rect.top) / rect.height) * maskCanvas.height
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const coords = getCoordinates(e);
    if (!coords) return;
    setIsDrawing(true);
    lastPosRef.current = coords;

    // Draw single dot on touch start
    draw(e);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const ctx = maskCanvas.getContext('2d');
    if (!ctx) return;

    const coords = getCoordinates(e);
    if (!coords) return;

    ctx.beginPath();
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isEraser) {
      // In eraser mode, we clear the transparent paths
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      // Draw semi-transparent cyan mask so user sees what is selected
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
    }

    if (lastPosRef.current) {
      ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
      ctx.lineTo(coords.x, coords.y);
      ctx.stroke();
    } else {
      ctx.arc(coords.x, coords.y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    lastPosRef.current = coords;
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    lastPosRef.current = null;
  };

  const clearMask = () => {
    const maskCanvas = maskCanvasRef.current;
    if (maskCanvas) {
      const ctx = maskCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      }
    }
  };

  // Compile final black-and-white high-contrast mask base64 matrix
  const generateAndSendInpaint = async () => {
    if (!baseImage) return;
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;

    // We build an offscreen high-contrast canvas: pixels that have alpha are turned white (#FFF), non-alpha are (#000)
    const offscreen = document.createElement('canvas');
    offscreen.width = maskCanvas.width;
    offscreen.height = maskCanvas.height;
    const offctx = offscreen.getContext('2d');
    if (!offctx) return;

    // Default black background
    offctx.fillStyle = '#000000';
    offctx.fillRect(0, 0, offscreen.width, offscreen.height);

    // Draw active mask onto offscreen
    offctx.drawImage(maskCanvas, 0, 0);

    // Filter pixels: convert any colored/alpha mask elements to white
    const imgData = offctx.getImageData(0, 0, offscreen.width, offscreen.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i+1];
      const b = data[i+2];
      const alpha = data[i+3];

      // If there was colored drawn content
      if (r > 0 || g > 0 || b > 0 || alpha > 50) {
        data[i] = 255;   // R
        data[i+1] = 255; // G
        data[i+2] = 255; // B
        data[i+3] = 255; // Alpha fully visible
      } else {
        data[i] = 0;
        data[i+1] = 0;
        data[i+2] = 0;
        data[i+3] = 255;
      }
    }
    offctx.putImageData(imgData, 0, 0);

    const exportedMaskBase64 = offscreen.toDataURL('image/png');
    const exportedBaseImage64 = baseImage; // already loaded base64 representation

    const randomSeed = Math.floor(Math.random() * 2000000000);

    await onGenerate('inpaint', {
      prompt,
      negativePrompt,
      width: dims.width,
      height: dims.height,
      steps,
      cfg,
      denoise,
      seed: randomSeed,
      initImage: exportedBaseImage64,
      maskImage: exportedMaskBase64
    });
  };

  return (
    <div id="inpaint_studio_root" className="grid grid-cols-1 lg:grid-cols-4 gap-6 p-4 h-full">
      {/* Studio Workbench Area */}
      <div className="lg:col-span-3 flex flex-col glass rounded-2xl overflow-hidden min-h-[500px]">
        {/* Header toolbar */}
        <div className="flex flex-wrap items-center justify-between border-b border-white/5 p-4 bg-[#0a0a0f] space-y-2 sm:space-y-0">
          <div className="flex items-center space-x-3">
            <span className="flex h-2 w-2 rounded-full bg-[#00f0ff] animate-pulse"></span>
            <h2 className="text-sm font-semibold tracking-wide uppercase text-white font-sans">
              Inpaint Canvas
            </h2>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsEraser(false)}
              className={`p-2 rounded-lg transition-all ${!isEraser ? 'bg-[#00f0ff]/15 border border-[#00f0ff]/40 text-[#00f0ff]' : 'border border-white/5 text-gray-400 hover:text-white hover:bg-white/5'}`}
              title="Mask Brush"
            >
              <Paintbrush className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsEraser(true)}
              className={`p-2 rounded-lg transition-all ${isEraser ? 'bg-[#00f0ff]/15 border border-[#00f0ff]/40 text-[#00f0ff]' : 'border border-white/5 text-gray-400 hover:text-white hover:bg-white/5'}`}
              title="Eraser"
            >
              <Eraser className="w-4 h-4" />
            </button>
            <span className="h-6 w-[1px] bg-white/10"></span>
            
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-gray-400">Brush size:</span>
              <input 
                type="range" 
                min="5" 
                max="100" 
                value={brushSize} 
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-24 accent-[#00f0ff]"
              />
              <span className="w-8 font-mono text-center text-[#00f0ff]">{brushSize}px</span>
            </div>

            <span className="h-6 w-[1px] bg-white/10"></span>
            <button
              onClick={clearMask}
              disabled={!baseImage}
              className="px-3 py-1.5 rounded-lg border border-red-500/10 hover:border-red-500/30 hover:bg-red-500/5 text-red-400 disabled:opacity-40 disabled:hover:bg-transparent text-xs flex items-center space-x-1.5 transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Mask</span>
            </button>
          </div>
        </div>

        {/* Canvas Display Viewport */}
        <div 
          ref={containerRef}
          className="flex-1 flex items-center justify-center p-6 canvas-area relative min-h-[350px] overflow-auto select-none"
        >
          {!baseImage ? (
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center p-8 border-2 border-dashed border-white/10 rounded-2xl max-w-sm"
            >
              <ImageIcon className="w-12 h-12 text-[#00f0ff]/40 mx-auto mb-4" />
              <h3 className="text-white font-medium mb-1.5">No Base Canvas Photo</h3>
              <p className="text-xs text-gray-400 mb-6">
                Upload a portrait or frame, then brush over the exact areas you want the model to redesign or edit based on your prompt.
              </p>
              
              <div className="flex flex-col space-y-2">
                <label className="flex items-center justify-center space-x-2 w-full px-4 py-2 bg-gradient-to-r from-[#00f0ff]/20 to-[#00f0ff]/5 hover:from-[#00f0ff]/30 hover:to-[#00f0ff]/10 border border-[#00f0ff]/50 text-[#00f0ff] rounded-xl text-xs font-semibold cursor-pointer transition-all">
                  <Upload className="w-4 h-4" />
                  <span>Upload Base Photo</span>
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={handleFileUpload} 
                    className="hidden" 
                  />
                </label>

                <button
                  onClick={() => setIsDrawerOpen(true)}
                  className="flex items-center justify-center space-x-2 w-full px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl text-xs font-medium cursor-pointer transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#00f0ff]" />
                  <span>Choose from Studio History</span>
                </button>
              </div>
            </motion.div>
          ) : (
            <div 
              className="relative shadow-2xl rounded-lg overflow-hidden border border-white/10 bg-black"
              style={{ width: dims.width, height: dims.height }}
            >
              {/* Backing reference picture */}
              <canvas 
                ref={baseCanvasRef} 
                className="absolute top-0 left-0"
                style={{ width: dims.width, height: dims.height }}
              />

              {/* Foreground mask overlay drawing container */}
              <canvas 
                ref={maskCanvasRef}
                className="absolute top-0 left-0 z-10 cursor-crosshair touch-none"
                style={{ width: dims.width, height: dims.height }}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
            </div>
          )}

          {/* Close/Reset Image bar */}
          {baseImage && (
            <button
              onClick={() => {
                setBaseImage(null);
                clearMask();
              }}
              className="absolute top-4 right-4 p-2 bg-[#0a0a0f]/90 border border-white/10 rounded-lg text-gray-400 hover:text-white transition-all shadow-md z-20"
              title="Change Image"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inpainting Configuration Sidebar Drawer */}
      <div className="glass rounded-2xl p-4 flex flex-col justify-between overflow-y-auto max-h-[85vh] lg:max-h-full">
        <div className="space-y-5">
          <div className="flex items-center space-x-2 pb-3 border-b border-white/5">
            <Sliders className="w-4 h-4 text-[#00f0ff]" />
            <h3 className="text-xs font-semibold text-white uppercase font-sans tracking-wider">Parameters</h3>
          </div>

          {/* Denoise Strength slider */}
          <div className="space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Denoise Strength:</span>
              <span className="font-bold text-[#00f0ff]">{denoise}</span>
            </div>
            <input 
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={denoise}
              onChange={(e) => setDenoise(Number(e.target.value))}
              className="w-full accent-[#00f0ff] cursor-pointer"
            />
            <p className="text-[10px] text-gray-500 leading-normal text-left font-sans">
              Lower retains background structure. Standard values are 0.65 - 0.85 for new details.
            </p>
          </div>

          {/* Inference Steps slider */}
          <div className="space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Model Steps:</span>
              <span className="font-bold text-[#00f0ff]">{steps}</span>
            </div>
            <input 
              type="range"
              min="10"
              max="50"
              step="1"
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-full accent-[#00f0ff] cursor-pointer"
            />
          </div>

          {/* CFG slider */}
          <div className="space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between items-center">
              <span className="text-gray-400">CFG Scale:</span>
              <span className="font-bold text-[#00f0ff]">{cfg}</span>
            </div>
            <input 
              type="range"
              min="1.0"
              max="15.0"
              step="0.5"
              value={cfg}
              onChange={(e) => setCfg(Number(e.target.value))}
              className="w-full accent-[#00f0ff] cursor-pointer"
            />
          </div>

          <span className="block border-t border-white/5"></span>

          {/* Inpaint Prompts Input */}
          <div className="space-y-2 text-left">
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">Target Prompt:</label>
            <textarea
              className="w-full h-24 p-3 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#00f0ff]/50 transition-all font-sans resize-none text-left"
              placeholder="Describe the elements to inject inside the masked boundary... (e.g., 'a futuristic highly detailed cybernetic eye, electric cyan glowing circuits, octane render')"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <div className="space-y-2 text-left">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider">Negative Prompt:</label>
            <textarea
              className="w-full h-16 p-2 bg-black/40 border border-white/5 rounded-xl text-[11px] text-gray-400 placeholder-gray-600 focus:outline-none focus:border-[#00f0ff]/30 transition-all font-sans resize-none text-left"
              placeholder="e.g. text, watermark, bad symmetry"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
            />
          </div>
        </div>

        {/* Generate / Action Button */}
        <div className="pt-4 mt-4 border-t border-white/5 space-y-3">
          <button
            onClick={generateAndSendInpaint}
            disabled={!baseImage || !prompt.trim() || isGenerating}
            className="w-full py-3 bg-[#00f0ff] text-[#0a0a0f] font-bold rounded-xl text-xs flex justify-center items-center space-x-2 glow-cyan hover:opacity-90 disabled:opacity-30 disabled:hover:opacity-30 transition-all cursor-pointer active:scale-[0.98]"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Generating Pixels...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-[#0a0a0f] text-[#0a0a0f]" />
                <span>Inject Custom Mask (Inpaint)</span>
              </>
            )}
          </button>
          <div className="text-[10px] text-center text-gray-500 leading-normal">
            Active Provider: <span className="text-[#00f0ff] uppercase">{activeProvider}</span>
          </div>
        </div>
      </div>

      {/* Background gallery selection Overlay drawer */}
      <AnimatePresence>
        {isDrawerOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex justify-end">
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="w-full max-w-md bg-[#0a0a0f] border-l border-white/10 h-full p-6 flex flex-col justify-between"
            >
              <div className="space-y-6 overflow-y-auto flex-1">
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                  <div className="flex items-center space-x-2">
                    <ImageIcon className="w-4 h-4 text-[#00f0ff]" />
                    <h3 className="text-sm font-semibold text-white">Select Base Canvas Picture</h3>
                  </div>
                  <button 
                    onClick={() => setIsDrawerOpen(false)}
                    className="p-1.5 hover:bg-white/5 rounded-lg text-gray-400 hover:text-white transition-all"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {gallery.filter(item => item.type === 'image').length === 0 ? (
                  <div className="text-center py-12 text-xs text-gray-500">
                    Your studio generation history is empty. Render some Text-to-Images first in the Image Studio drawer!
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 pb-8">
                    {gallery.filter(item => item.type === 'image').map((rawItem) => (
                      <div 
                        key={rawItem.id}
                        onClick={() => {
                          setBaseImage(rawItem.url);
                          setIsDrawerOpen(false);
                        }}
                        className="group relative aspect-square rounded-xl border border-white/5 overflow-hidden bg-black/40 cursor-pointer hover:border-[#00f0ff]/50 transition-all"
                      >
                        <img 
                          src={rawItem.url} 
                          alt="base option" 
                          className="w-full h-full object-cover group-hover:scale-105 transition-all"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center">
                          <span className="text-[10px] text-[#00f0ff] font-semibold tracking-wider uppercase bg-[#000]/60 px-2 py-1 rounded-md border border-[#00f0ff]/30">Load Image</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
