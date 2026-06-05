import React, { useState, useEffect, useRef } from 'react';
import { X, ZoomIn, ZoomOut, Move, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ImageLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  prompt: string;
  onPrev?: () => void;
  onNext?: () => void;
}

export default function ImageLightbox({
  isOpen,
  onClose,
  imageUrl,
  prompt,
  onPrev,
  onNext
}: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const imageRef = useRef<HTMLImageElement | null>(null);

  // Reset scale and position when image URL changes
  useEffect(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, [imageUrl]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && onPrev) onPrev();
      if (e.key === 'ArrowRight' && onNext) onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onPrev, onNext]);

  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.5, 5));
  const handleZoomOut = () => {
    setScale(prev => {
      const next = Math.max(prev - 0.5, 1);
      if (next === 1) {
        setPosition({ x: 0, y: 0 }); // snap back
      }
      return next;
    });
  };
  const handleReset = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || scale <= 1) return;
    setPosition({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Wheel zoom handler
  const handleWheel = (e: React.WheelEvent) => {
    if (e.deltaY < 0) {
      setScale(prev => Math.min(prev + 0.25, 5));
    } else {
      setScale(prev => {
        const next = Math.max(prev - 0.25, 1);
        if (next === 1) {
          setPosition({ x: 0, y: 0 });
        }
        return next;
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      id="image_lightbox_overlay"
      className="fixed inset-0 bg-black/95 z-55 flex flex-col justify-between select-none overflow-hidden"
    >
      {/* Top bar controls */}
      <div className="pb-4 p-6 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between z-10">
        <div className="text-left max-w-xl pr-4">
          <span className="text-[10px] text-[#00f0ff] font-mono tracking-widest uppercase font-bold">Lightbox High-Res Viewer</span>
          <p className="text-xs text-gray-300 font-medium line-clamp-1 mt-0.5" title={prompt}>{prompt}</p>
        </div>

        <div className="flex items-center space-x-3">
          {/* Zoom Controls */}
          <div className="flex bg-white/5 border border-white/10 rounded-xl p-1 gap-1">
            <button
              onClick={handleZoomOut}
              disabled={scale <= 1}
              className="p-1.5 hover:bg-white/5 text-gray-300 hover:text-white disabled:opacity-30 rounded-lg transition-all cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono font-bold text-[#00f0ff] px-2 flex items-center bg-black/40 rounded-lg min-w-[45px] justify-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={handleZoomIn}
              disabled={scale >= 5}
              className="p-1.5 hover:bg-white/5 text-gray-300 hover:text-white disabled:opacity-30 rounded-lg transition-all cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={handleReset}
              disabled={scale === 1 && position.x === 0 && position.y === 0}
              className="p-1.5 hover:bg-white/5 text-gray-300 hover:text-white disabled:opacity-30 rounded-lg transition-all cursor-pointer"
              title="Reset Zoom"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 border border-white/10 text-gray-400 hover:text-white rounded-xl transition-all cursor-pointer"
            title="Close Lightbox"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Central visual viewing stage */}
      <div 
        className={`flex-1 relative flex items-center justify-center p-4 ${scale > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        {/* Navigation Controls */}
        {onPrev && (
          <button
            onClick={(e) => { e.stopPropagation(); onPrev(); }}
            className="absolute left-6 p-3 bg-black/60 border border-white/10 hover:bg-black text-gray-400 hover:text-white rounded-full transition-all z-10 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Interactive Panning Viewport */}
        <div className="w-full h-full flex items-center justify-center overflow-hidden">
          <motion.img
            ref={imageRef}
            src={imageUrl}
            alt={prompt}
            style={{
              x: position.x,
              y: position.y,
              scale: scale,
            }}
            className="max-w-full max-h-[80vh] object-contain select-none pointer-events-none"
            referrerPolicy="no-referrer"
            animate={{
              x: scale === 1 ? 0 : position.x,
              y: scale === 1 ? 0 : position.y,
            }}
            transition={isDragging ? { type: "tween", duration: 0 } : { type: "spring", damping: 30, stiffness: 220 }}
          />
        </div>

        {onNext && (
          <button
            onClick={(e) => { e.stopPropagation(); onNext(); }}
            className="absolute right-6 p-3 bg-black/60 border border-white/10 hover:bg-black text-gray-400 hover:text-white rounded-full transition-all z-10 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Bottom indicator hint line */}
      <div className="pb-6 p-4 bg-gradient-to-t from-black/80 to-transparent flex justify-center text-[11px] text-gray-400 gap-4 z-10">
        <span className="flex items-center gap-1.5 font-sans">
          <Move className="w-3.5 h-3.5 text-[#00f0ff]" /> 
          <span>{scale > 1 ? 'Drag image to explore full resolution' : 'Zoom wheel or pinch to enable pan controls'}</span>
        </span>
        <span className="hidden sm:inline text-gray-700">|</span>
        <span className="hidden sm:inline">Scale limit is 500%</span>
      </div>
    </div>
  );
}
