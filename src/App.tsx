/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Settings, 
  Image as ImageIcon, 
  Film, 
  Paintbrush, 
  Activity, 
  Settings2, 
  Layers, 
  AlertTriangle,
  Compass,
  Cpu,
  Bookmark,
  BellRing
} from 'lucide-react';
import { ProviderType, ProviderConfig, GenerationMode, GenerationParams, MediaItem, GenerationProgress } from './types';
import { getProviderAdapter } from './providers';
import ImageStudio from './components/ImageStudio';
import VideoStudio from './components/VideoStudio';
import InpaintStudio from './components/InpaintStudio';
import SettingsDrawer from './components/SettingsDrawer';
import GalleryHistory from './components/GalleryHistory';
import { motion, AnimatePresence } from 'motion/react';

const INITIAL_PROVIDERS_CONFIG: Record<ProviderType, ProviderConfig> = {
  comfyui: {
    id: 'comfyui',
    name: 'ComfyUI (Local Gaming Studio)',
    url: 'http://127.0.0.1:8188',
    status: 'idle',
    isConfigured: false
  },
  fal: {
    id: 'fal',
    name: 'Fal.ai (Cloud Studio)',
    url: 'https://queue.fal.run',
    apiKey: '',
    status: 'idle',
    isConfigured: false
  },
  replicate: {
    id: 'replicate',
    name: 'Replicate (Cloud Studio)',
    url: 'https://api.replicate.com',
    apiKey: '',
    status: 'idle',
    isConfigured: false
  },
  custom: {
    id: 'custom',
    name: 'Custom HTTP Gateway',
    url: '',
    apiKey: '',
    status: 'idle',
    isConfigured: false
  },
  xai: {
    id: 'xai',
    name: 'xAI Grok Studio',
    url: 'https://api.x.ai/v1',
    apiKey: '',
    status: 'idle',
    isConfigured: false
  },
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare AI / Gateway',
    url: 'https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/run/@cf/bytedance/stable-diffusion-xl-lightning',
    apiKey: '',
    status: 'idle',
    isConfigured: false
  }
};

export default function App() {
  // Navigation
  const [activeTab, setActiveTab] = useState<'image' | 'inpaint' | 'video'>('image');
  
  // Settings & configs
  const [activeProvider, setActiveProvider] = useState<ProviderType>('comfyui');
  const [providerConfigs, setProviderConfigs] = useState<Record<ProviderType, ProviderConfig>>(INITIAL_PROVIDERS_CONFIG);
  const [showSettings, setShowSettings] = useState(false);

  // Gallery items state
  const [gallery, setGallery] = useState<MediaItem[]>([]);
  const [lastGenerated, setLastGenerated] = useState<MediaItem | undefined>(undefined);

  // Interactive hooks for sending gallery photos to workspaces
  const [selectedBaseImage, setSelectedBaseImage] = useState<string | null>(null);
  const [selectedInitImage, setSelectedInitImage] = useState<string | null>(null);

  // Generation process state machine
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress>({
    status: 'idle',
    percent: 0,
    message: ''
  });

  // Toast Notifications
  const [toast, setToast] = useState<{ show: boolean; msg: string; type: 'info' | 'error' | 'success' }>({
    show: false,
    msg: '',
    type: 'info'
  });

  const showToast = (msg: string, type: 'info' | 'error' | 'success' = 'info') => {
    setToast({ show: true, msg, type });
    setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }));
    }, 5000);
  };

  // Restore configurations & history from local disk
  useEffect(() => {
    try {
      const storedHistory = localStorage.getItem('imagineforge_history');
      if (storedHistory) {
        const parsed = JSON.parse(storedHistory);
        setGallery(parsed);
        if (parsed.length > 0) {
          setLastGenerated(parsed[0]);
        }
      }

      const storedConfigs = localStorage.getItem('imagineforge_providers_config');
      if (storedConfigs) {
        setProviderConfigs(JSON.parse(storedConfigs));
      }

      const storedProviderId = localStorage.getItem('imagineforge_active_provider_id');
      if (storedProviderId) {
        setActiveProvider(storedProviderId as ProviderType);
      }
    } catch (e) {
      console.warn('Persistence restore failed. Session running in local RAM context.', e);
    }
  }, []);

  // Update config
  const handleUpdateConfig = (id: ProviderType, update: Partial<ProviderConfig>) => {
    setProviderConfigs((prev) => {
      const updated = {
        ...prev,
        [id]: {
          ...prev[id],
          ...update
        }
      };
      localStorage.setItem('imagineforge_providers_config', JSON.stringify(updated));
      return updated;
    });
  };

  // Change Provider
  const handleChangeProvider = (id: ProviderType) => {
    setActiveProvider(id);
    localStorage.setItem('imagineforge_active_provider_id', id);
    showToast(`Active studio backend changed to ${id.toUpperCase()}`, 'info');
  };

  // Run core generation adapters asynchronously
  const runGeneration = async (mode: GenerationMode, params: GenerationParams) => {
    if (isGenerating) return;

    setIsGenerating(true);
    setProgress({ status: 'starting', percent: 5, message: 'Loading adapter protocols...' });

    try {
      const adapter = getProviderAdapter(activeProvider);
      const activeConfig = providerConfigs[activeProvider];

      // Execute generation call mapping
      const resultMedia = await adapter.generate(
        mode,
        params,
        {
          url: activeConfig.url,
          apiKey: activeConfig.apiKey
        },
        (progressUpdate) => {
          setProgress(progressUpdate);
        }
      );

      // Successfully acquired result
      setGallery((prev) => {
        const updated = [resultMedia, ...prev];
        localStorage.setItem('imagineforge_history', JSON.stringify(updated));
        return updated;
      });

      setLastGenerated(resultMedia);
      setProgress({ status: 'success', percent: 100, message: 'Concept compiled successfully!' });
      showToast('Rendering task finalized! Concept saved to gallery.', 'success');
    } catch (err: any) {
      console.error('Task engine failure:', err);
      setProgress({ status: 'error', percent: 0, message: err.message });
      showToast(err.message || 'Workflow processing crashed. Check ComfyUI server terminal logs.', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  // Gallery actions
  const handleToggleFavorite = (id: string) => {
    setGallery((prev) => {
      const updated = prev.map((item) => 
        item.id === id ? { ...item, isFavorite: !item.isFavorite } : item
      );
      localStorage.setItem('imagineforge_history', JSON.stringify(updated));
      return updated;
    });
  };

  const handleDeleteItem = (id: string) => {
    setGallery((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem('imagineforge_history', JSON.stringify(updated));
      return updated;
    });
    showToast('Asset deleted from session database.', 'info');
  };

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white flex flex-col font-sans select-none overflow-x-hidden">
      
      {/* Header bar */}
      <header className="sticky top-0 z-40 bg-[#0a0a0f] border-b border-white/5 px-6 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center space-x-3">
          <div className="relative flex items-center justify-center">
            {/* Pulsing cybernetic electric cyan ring */}
            <span className="absolute inset-0 rounded-full bg-[#00f0ff]/10 animate-ping" />
            <div className="relative h-8 w-8 rounded bg-brand-cyan/15 border border-brand-cyan/30 flex items-center justify-center">
              {/* Elegant futuristic SVG Logo slot */}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00f0ff" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
          </div>
          <div className="text-left">
            <span className="text-sm font-bold tracking-widest text-white uppercase">
              IMAGINEFORGE <span className="opacity-40">BY HOPE THEORY</span>
            </span>
          </div>
        </div>

        {/* Tab categories switching Navigation */}
        <nav className="hidden md:flex bg-black/40 p-1 rounded-xl border border-white/5 text-[11px] font-bold uppercase tracking-wider">
          <button
            onClick={() => setActiveTab('image')}
            className={`px-4 py-1.5 rounded-lg flex items-center space-x-2 transition-all duration-200 cursor-pointer ${
              activeTab === 'image' 
                ? 'bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 font-bold' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Imagine Studio</span>
          </button>

          <button
            onClick={() => setActiveTab('inpaint')}
            className={`px-4 py-1.5 rounded-lg flex items-center space-x-2 transition-all duration-200 cursor-pointer ${
              activeTab === 'inpaint' 
                ? 'bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 font-bold' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span>Inpaint Studio</span>
          </button>

          <button
            onClick={() => setActiveTab('video')}
            className={`px-4 py-1.5 rounded-lg flex items-center space-x-2 transition-all duration-200 cursor-pointer ${
              activeTab === 'video' 
                ? 'bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 font-bold' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video Studio</span>
          </button>
        </nav>

        {/* Right tools (Status indicator + settings entry) */}
        <div className="flex items-center space-x-5">
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1">
            <div className="status-dot"></div>
            <span className="text-[10px] font-semibold uppercase tracking-tight text-[#00f0ff]/80">
              {activeProvider === 'comfyui' ? 'ComfyUI: Connected (Local)' : `${activeProvider.toUpperCase()}: Ready`}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-4 text-[10px] font-semibold uppercase tracking-wider font-mono text-white/50">
            <span>RTX 4080: <span className="text-[#00f0ff]">42°C</span></span>
            <span>VRAM: <span className="text-[#00f0ff]">6.2 / 16 GB</span></span>
          </div>

          <button
            onClick={() => setShowSettings(true)}
            className="p-1.5 border border-[#00f0ff]/20 bg-[#0d0d17]/65 rounded hover:border-[#00f0ff]/80 text-[#00f0ff] transition-all cursor-pointer glow-cyan/10"
            title="System Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main body content grid: split into Workbench (Left) vs History Gallery (Right) */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-4 overflow-hidden h-[calc(100vh-57px)] bg-[#0a0a0f]">
        
        {/* Left column (col-span-3): Workbench */}
        <div className="lg:col-span-3 flex flex-col overflow-y-auto border-r border-white/5 relative h-full">
          
          {/* Active Tab render routing */}
          {activeTab === 'image' && (
            <ImageStudio
              activeProvider={activeProvider}
              onGenerate={runGeneration}
              isGenerating={isGenerating}
              onLoadReference={(url) => setSelectedInitImage(url)}
              lastGeneratedItem={lastGenerated}
            />
          )}

          {activeTab === 'inpaint' && (
            <InpaintStudio
              gallery={gallery}
              activeProvider={activeProvider}
              onGenerate={runGeneration}
              isGenerating={isGenerating}
              progress={progress}
              onAddToGallery={(item) => {
                setGallery(prev => [item, ...prev]);
                setLastGenerated(item);
              }}
            />
          )}

          {activeTab === 'video' && (
            <VideoStudio
              activeProvider={activeProvider}
              onGenerate={runGeneration}
              isGenerating={isGenerating}
            />
          )}

          {/* Generative overlay loader overlay (WS events update) */}
          <AnimatePresence>
            {isGenerating && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-[#0a0a0f]/85 backdrop-blur-md z-30 flex flex-col justify-center items-center p-6 text-center"
              >
                <div className="max-w-md w-full glass rounded-3xl p-6 shadow-[0_0_50px_rgba(0,240,255,0.15)] flex flex-col items-center">
                  
                  {/* Cybernetic rotating indicator card */}
                  <div className="relative h-20 w-20 flex items-center justify-center mb-6">
                    <span className="absolute inset-0 rounded-full border border-dashed border-[#00f0ff]/30 animate-spin" style={{ animationDuration: '4s' }} />
                    <span className="absolute inset-2 rounded-full border border-[#00f0ff]/60 animate-ping" />
                    <div className="h-12 w-12 rounded-full bg-black border border-[#00f0ff]/40 flex items-center justify-center shadow-inner">
                      <Cpu className="w-5 h-5 text-[#00f0ff]" />
                    </div>
                  </div>

                  <h3 className="text-sm font-semibold tracking-wide uppercase text-white font-sans">
                    Hope Theory Renderer Active
                  </h3>
                  
                  {/* Dynamic percentage */}
                  <div className="text-3xl font-extrabold font-mono text-[#00f0ff] mt-2 shadow-text">
                    {progress.percent}%
                  </div>

                  {/* Rendering Progress Bar */}
                  <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden mt-4 border border-white/5">
                    <motion.div 
                      className="h-full bg-gradient-to-r from-[#00f0ff] to-cyan-400"
                      initial={{ width: '0%' }}
                      animate={{ width: `${progress.percent}%` }}
                      transition={{ duration: 0.1 }}
                    />
                  </div>

                  {/* Dynamic stream logs from comfy websocket */}
                  <p className="text-[11px] font-mono text-gray-400 mt-4 h-8 flex items-center text-center line-clamp-1 italic px-2">
                    {progress.message || 'Queued pipeline on gaming hardware...'}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right column (col-span-1): Persistent list Gallery drawer */}
        <div className="lg:col-span-1 border-t lg:border-t-0 border-white/5 h-full bg-[#0a0a14]">
          <GalleryHistory
            items={gallery}
            onToggleFavorite={handleToggleFavorite}
            onDeleteItem={handleDeleteItem}
            onSelectBaseImage={(url) => {
              setSelectedBaseImage(url);
              setActiveTab('inpaint');
              showToast('Image loaded as base canvas inside Inpaint Studio!', 'success');
            }}
            onSelectInitImage={(url) => {
              setSelectedInitImage(url);
              setActiveTab('image');
              showToast('Image loaded as reference in Image-to-Image!', 'success');
            }}
            onSelectVideoRef={(url) => {
              setActiveTab('video');
              showToast('Clip loaded as cinematic video reference!', 'success');
            }}
          />
        </div>
      </main>

      {/* Settings Drawer Slidein */}
      <AnimatePresence>
        {showSettings && (
          <SettingsDrawer
            configs={providerConfigs}
            activeProviderId={activeProvider}
            onChangeProvider={handleChangeProvider}
            onUpdateConfig={handleUpdateConfig}
            onClose={() => setShowSettings(false)}
          />
        )}
      </AnimatePresence>

      {/* Floating System notifications block */}
      <AnimatePresence>
        {toast.show && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 50, x: '-50%' }}
            className={`fixed bottom-6 left-1/2 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center space-x-3.5 border ${
              toast.type === 'error' 
                ? 'bg-red-500/10 border-red-500/20 text-red-400' 
                : toast.type === 'success' 
                  ? 'bg-green-500/10 border-green-500/20 text-green-400' 
                  : 'bg-black/80 border-white/10 text-gray-200'
            }`}
          >
            <BellRing className="w-4 h-4 text-[#00f0ff] animate-bounce" />
            <span className="text-xs font-medium font-sans leading-relaxed tracking-wide select-text">{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Simple mobile tabs footer bar */}
      <footer className="md:hidden sticky bottom-0 left-0 right-0 z-40 bg-[#07070d]/95 backdrop-blur-2xl border-t border-white/5 py-3 p-4 flex justify-around text-[10px] font-bold uppercase select-none">
        <button
          onClick={() => setActiveTab('image')}
          className={`flex flex-col items-center space-y-1 ${activeTab === 'image' ? 'text-[#00f0ff]' : 'text-gray-500'}`}
        >
          <ImageIcon className="w-4.5 h-4.5" />
          <span>Imagine</span>
        </button>
        <button
          onClick={() => setActiveTab('inpaint')}
          className={`flex flex-col items-center space-y-1 ${activeTab === 'inpaint' ? 'text-[#00f0ff]' : 'text-gray-500'}`}
        >
          <Paintbrush className="w-4.5 h-4.5" />
          <span>Inpaint</span>
        </button>
        <button
          onClick={() => setActiveTab('video')}
          className={`flex flex-col items-center space-y-1 ${activeTab === 'video' ? 'text-[#00f0ff]' : 'text-gray-500'}`}
        >
          <Film className="w-4.5 h-4.5" />
          <span>Video</span>
        </button>
      </footer>
    </div>
  );
}
