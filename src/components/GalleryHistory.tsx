/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Heart, 
  Trash2, 
  Download, 
  ExternalLink, 
  Layers, 
  Paintbrush, 
  Play, 
  Image as ImageIcon,
  Film,
  Menu,
  Check,
  Star,
  X
} from 'lucide-react';
import { MediaItem } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface GalleryHistoryProps {
  items: MediaItem[];
  onToggleFavorite: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onSelectBaseImage: (url: string) => void;
  onSelectInitImage: (url: string) => void;
  onSelectVideoRef: (url: string) => void;
}

export default function GalleryHistory({
  items,
  onToggleFavorite,
  onDeleteItem,
  onSelectBaseImage,
  onSelectInitImage,
  onSelectVideoRef
}: GalleryHistoryProps) {
  const [filter, setFilter] = useState<'all' | 'favorites' | 'images' | 'videos'>('all');
  const [activeItem, setActiveItem] = useState<MediaItem | null>(null);

  const filteredItems = items.filter((item) => {
    if (filter === 'favorites') return item.isFavorite;
    if (filter === 'images') return item.type === 'image';
    if (filter === 'videos') return item.type === 'video';
    return true;
  });

  const handleDownload = async (item: MediaItem) => {
    try {
      // In some sandboxed browsers, writing to disk directly from blobs or foreign CORS URLs works via direct window downloads.
      const response = await fetch(item.url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `ImagineForge_${item.mode}_${item.id}.${item.type === 'video' ? 'mp4' : 'png'}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {
      // Fallback
      window.open(item.url, '_blank');
    }
  };

  return (
    <div id="gallery_history_root" className="flex flex-col h-full bg-[#0a0a0f] border-r border-white/5 p-4 overflow-y-auto max-h-[85vh] lg:max-h-full">
      {/* Title */}
      <div className="flex items-center space-x-2 border-b border-white/5 pb-3 mb-4">
        <Heart className="w-4 h-4 text-[#00f0ff]" />
        <h3 className="text-xs font-semibold text-white uppercase tracking-wider font-sans">
          Forge History / Gallery
        </h3>
      </div>

      {/* Categories buttons */}
      <div className="grid grid-cols-4 gap-1 bg-black/45 p-1 rounded-lg border border-white/5 mb-4 text-[10px] font-semibold uppercase">
        {(['all', 'favorites', 'images', 'videos'] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`py-1 rounded transition-all text-center ${
              filter === cat 
                ? 'bg-white/5 text-[#00f0ff]' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grid listing */}
      {filteredItems.length === 0 ? (
        <div className="flex-1 flex flex-col justify-center items-center py-12 text-center border border-dashed border-white/5 rounded-2xl p-4 bg-black/10">
          <ImageIcon className="w-8 h-8 text-gray-600 mb-2" />
          <p className="text-[11px] text-gray-400 leading-normal">
            No items generated yet in this session database.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 overflow-y-auto">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              onClick={() => setActiveItem(item)}
              className={`group relative aspect-square rounded-xl border overflow-hidden cursor-pointer bg-[#0c0c14] transition-all duration-200 ${
                activeItem?.id === item.id 
                  ? 'border-[#00f0ff] shadow-[0_0_15px_rgba(0,240,255,0.15)]' 
                  : 'border-white/5 hover:border-white/15'
              }`}
            >
              {item.type === 'video' ? (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <Play className="w-6 h-6 text-[#00f0ff]/50 group-hover:text-[#00f0ff] transition-all z-10" />
                  {/* Attempt showing thumbnail or fallback symbol */}
                  <div className="absolute inset-0 bg-gradient-to-tr from-cyan-900/10 to-indigo-900/20" />
                  <span className="absolute bottom-2 left-2 text-[9px] font-mono text-gray-400 font-semibold bg-black/60 px-1.5 py-0.5 rounded border border-white/5 flex items-center space-x-1">
                    <Film className="w-2.5 h-2.5" /> <span>VIDEO</span>
                  </span>
                </div>
              ) : (
                <img
                  src={item.url}
                  alt={item.prompt}
                  className="w-full h-full object-cover transition-transform group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
              )}

              {/* Action buttons inside card */}
              <div className="absolute top-2 right-2 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-all">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(item.id);
                  }}
                  className={`p-1 bg-black/75 hover:bg-black border border-white/10 rounded-md transition-all ${item.isFavorite ? 'text-yellow-400' : 'text-gray-400 hover:text-white'}`}
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>

              {/* Hover Prompt text display overlay */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-2 text-left opacity-0 group-hover:opacity-100 transition-all">
                <p className="text-[10px] text-gray-200 font-medium line-clamp-2 leading-relaxed">{item.prompt}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Open single magnified detail panel */}
      <AnimatePresence>
        {activeItem && (
          <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 select-none">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#0c0c14] border border-white/10 p-5 rounded-2xl max-w-2xl w-full flex flex-col md:flex-row gap-5 relative"
            >
              <button
                onClick={() => setActiveItem(null)}
                className="absolute top-3 right-3 p-1.5 hover:bg-white/5 text-gray-400 hover:text-white rounded-lg transition-all z-20"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Media viewer left pane */}
              <div className="flex-1 rounded-xl overflow-hidden max-h-[350px] bg-black flex items-center justify-center border border-white/5">
                {activeItem.type === 'video' ? (
                  <video
                    src={activeItem.url}
                    controls
                    autoPlay
                    loop
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <img
                    src={activeItem.url}
                    alt={activeItem.prompt}
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>

              {/* Description metadata right pane */}
              <div className="w-full md:w-64 text-left flex flex-col justify-between">
                <div className="space-y-4">
                  <div>
                    <span className="text-[8px] font-mono text-[#00f0ff] uppercase tracking-widest bg-[#00f0ff]/10 border border-[#00f0ff]/20 px-2.5 py-1 rounded">
                      Ref #{activeItem.id.slice(-4)}
                    </span>
                    <h4 className="text-xs font-semibold text-white tracking-wide mt-2 pt-1">Cinematic prompt</h4>
                    <p className="text-[11px] text-gray-400 leading-relaxed mt-1 line-clamp-5 select-text hover:text-white transition-all">{activeItem.prompt}</p>
                  </div>

                  <div className="border-t border-white/5 pt-3 grid grid-cols-2 gap-2 text-[9px] font-mono text-gray-400">
                    <div>
                      <span>Width:</span> <span className="text-[#00f0ff] font-bold">{activeItem.params?.width || 1024}</span>
                    </div>
                    <div>
                      <span>Height:</span> <span className="text-[#00f0ff] font-bold">{activeItem.params?.height || 1024}</span>
                    </div>
                    <div>
                      <span>Sampler:</span> <span className="text-gray-200">euler</span>
                    </div>
                    <div>
                      <span>Steps:</span> <span className="text-gray-200">{activeItem.params?.steps || 25}</span>
                    </div>
                  </div>
                </div>

                {/* Send/Transfer to studio workspaces */}
                <div className="space-y-2 pt-4 border-t border-white/5 mt-4 text-[10px] font-semibold uppercase font-sans">
                  <div className="text-gray-500 text-[8px] font-mono font-bold tracking-widest pl-1">Inject Concept Into Workbenches</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {activeItem.type === 'image' && (
                      <>
                        <button
                          onClick={() => {
                            onSelectBaseImage(activeItem.url);
                            setActiveItem(null);
                          }}
                          className="py-1.5 bg-white/5 hover:bg-[#00f0ff]/10 hover:text-[#00f0ff] border border-white/10 rounded-lg text-center flex items-center justify-center space-x-1.5 transition-all text-[9.5px]"
                        >
                          <Paintbrush className="w-3 h-3 text-[#00f0ff]" />
                          <span>Base Mask</span>
                        </button>
                        <button
                          onClick={() => {
                            onSelectInitImage(activeItem.url);
                            setActiveItem(null);
                          }}
                          className="py-1.5 bg-white/5 hover:bg-[#00f0ff]/10 hover:text-[#00f0ff] border border-white/10 rounded-lg text-center flex items-center justify-center space-x-1.5 transition-all text-[9.5px]"
                        >
                          <Layers className="w-3 h-3 text-cyan-400" />
                          <span>Image-2-Image</span>
                        </button>
                      </>
                    )}
                    {activeItem.type === 'video' ? (
                      <button
                        onClick={() => {
                          onSelectVideoRef(activeItem.url);
                          setActiveItem(null);
                        }}
                        className="col-span-2 py-1.5 bg-white/5 hover:bg-[#00f0ff]/10 hover:text-[#00f0ff] border border-white/10 rounded-lg text-center flex items-center justify-center space-x-1.5 transition-all"
                      >
                        <Film className="w-3 h-3 text-[#00f0ff]" />
                        <span>Use Video Ref</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => handleDownload(activeItem)}
                      className="py-1.5 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-[#00f0ff] rounded-lg text-center flex items-center justify-center space-x-1.5 transition-all text-[9.5px]"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save to PC</span>
                    </button>
                    <button
                      onClick={() => {
                        onDeleteItem(activeItem.id);
                        setActiveItem(null);
                      }}
                      className="py-1.5 bg-red-500/10 hover:bg-red-500/25 text-red-400 rounded-lg text-center flex items-center justify-center space-x-1.5 transition-all text-[9.5px]"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
