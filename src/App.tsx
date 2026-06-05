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
  BellRing,
  RefreshCw
} from 'lucide-react';
import { ProviderType, ProviderConfig, GenerationMode, GenerationParams, MediaItem, GenerationProgress } from './types';
import { getProviderAdapter, isApiOnlyProvider, shouldTriggerRestrictedUi, validateProviderSelection, testAdapterConnection } from './providers';
import ImageStudio from './components/ImageStudio';
import VideoStudio from './components/VideoStudio';
import InpaintStudio from './components/InpaintStudio';
import SettingsDrawer from './components/SettingsDrawer';
import GalleryHistory from './components/GalleryHistory';
import { motion, AnimatePresence } from 'motion/react';

const INITIAL_PROVIDERS_CONFIG: Record<ProviderType, ProviderConfig> = {
  fal: {
    id: 'fal',
    name: 'Fal.ai (Cloud Studio)',
    url: 'https://queue.fal.run',
    apiKey: (typeof process !== 'undefined' && process.env && (process.env.FAL_API_KEY || process.env.FAL_KEY)) || '',
    status: 'idle',
    isConfigured: false
  },
  replicate: {
    id: 'replicate',
    name: 'Replicate (Cloud Studio)',
    url: 'https://api.replicate.com',
    apiKey: (typeof process !== 'undefined' && process.env && process.env.REPLICATE_API_TOKEN) || '',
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
    apiKey: (typeof process !== 'undefined' && process.env && process.env.XAI_API_KEY) || '',
    status: 'idle',
    isConfigured: false
  },
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare AI / Gateway',
    url: 'https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/run/@cf/bytedance/stable-diffusion-xl-lightning',
    apiKey: (typeof process !== 'undefined' && process.env && process.env.CLOUDFLARE_API_TOKEN) || '',
    status: 'idle',
    isConfigured: false
  }
};

export default function App() {
  // Navigation
  const [activeTab, setActiveTab ] = useState<'image' | 'inpaint' | 'video'>('image');
  
  // Settings & configs
  const [activeProvider, setActiveProvider] = useState<ProviderType>('fal');
  const [providerConfigs, setProviderConfigs] = useState<Record<ProviderType, ProviderConfig>>(INITIAL_PROVIDERS_CONFIG);
  const [showSettings, setShowSettings] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);

  // Default Generation Presets
  const [defaultAspect, setDefaultAspect] = useState<'1:1' | '16:9' | '9:16' | '4:3'>(() => {
    return (localStorage.getItem('imagineforge_default_aspect') as '1:1' | '16:9' | '9:16' | '4:3') || '1:1';
  });
  const [defaultWidth, setDefaultWidth] = useState<number>(() => {
    return Number(localStorage.getItem('imagineforge_default_width')) || 1024;
  });
  const [defaultHeight, setDefaultHeight] = useState<number>(() => {
    return Number(localStorage.getItem('imagineforge_default_height')) || 1024;
  });

  const handleSaveDefaults = (aspect: '1:1' | '16:9' | '9:16' | '4:3', w: number, h: number) => {
    setDefaultAspect(aspect);
    setDefaultWidth(w);
    setDefaultHeight(h);
    localStorage.setItem('imagineforge_default_aspect', aspect);
    localStorage.setItem('imagineforge_default_width', String(w));
    localStorage.setItem('imagineforge_default_height', String(h));
  };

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

  // Dynamic heartbeat connection checking
  const verifyActiveProviderHeartbeat = async (providerId: ProviderType, currentConfigs: Record<ProviderType, ProviderConfig>) => {
    const config = currentConfigs[providerId];
    if (!config) return;

    // For third-party cloud APIs, only check if there is an api token key provided
    if (!config.apiKey && providerId !== 'fal') {
      setProviderConfigs(prev => ({
        ...prev,
        [providerId]: { ...prev[providerId], status: 'idle', isConfigured: false }
      }));
      return;
    }

    setIsTestingConnection(true);

    try {
      const res = await testAdapterConnection(providerId, config.url, config.apiKey);
      setProviderConfigs(prev => ({
        ...prev,
        [providerId]: {
          ...prev[providerId],
          status: res.success ? 'connected' : 'error',
          errorMessage: res.success ? undefined : res.message,
          isConfigured: res.success
        }
      }));
    } catch (e: any) {
      setProviderConfigs(prev => ({
        ...prev,
        [providerId]: {
          ...prev[providerId],
          status: 'error',
          errorMessage: e.message || 'Heartbeat rejected',
          isConfigured: false
        }
      }));
    } finally {
      setIsTestingConnection(false);
    }
  };

  // Tab change router with API-only limits validation helper
  const handleTabClick = (tabId: 'image' | 'inpaint' | 'video') => {
    const requestedMode = tabId === 'image' ? 't2i' : tabId === 'inpaint' ? 'inpaint' : 't2v';
    const validation = validateProviderSelection(activeProvider, requestedMode);
    if (!validation.allowed) {
      showToast(validation.reason || "This workspace is not supported by your selected provider.", "error");
      return;
    }
    setActiveTab(tabId);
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
      let currentConfigs = { ...INITIAL_PROVIDERS_CONFIG };
      if (storedConfigs) {
        try {
          const parsed = JSON.parse(storedConfigs);
          const merged = { ...INITIAL_PROVIDERS_CONFIG };
          Object.keys(parsed).forEach((k) => {
            const pk = k as ProviderType;
            if (parsed[pk]) {
              merged[pk] = {
                ...merged[pk],
                ...parsed[pk],
                apiKey: parsed[pk].apiKey || merged[pk].apiKey || ''
              };
            }
          });
          currentConfigs = merged;
          setProviderConfigs(currentConfigs);
        } catch (e) {
          setProviderConfigs(INITIAL_PROVIDERS_CONFIG);
        }
      } else {
        setProviderConfigs(INITIAL_PROVIDERS_CONFIG);
      }

      const storedProviderId = localStorage.getItem('imagineforge_active_provider_id');
      let activeId: ProviderType = 'fal';
      if (storedProviderId && storedProviderId !== 'comfyui') {
        activeId = storedProviderId as ProviderType;
        setActiveProvider(activeId);
      } else {
        setActiveProvider('fal');
      }

      // Check current active tab on load to make sure it matches
      const initialMode = activeTab === 'image' ? 't2i' : activeTab === 'inpaint' ? 'inpaint' : 't2v';
      if (!validateProviderSelection(activeId, initialMode).allowed) {
        setActiveTab('image');
      }

      // Run dynamic heartbeat on load
      setTimeout(() => {
        verifyActiveProviderHeartbeat(activeId, currentConfigs);
      }, 500);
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
      // If updating the active provider, run heartbeat on the updated config
      if (id === activeProvider) {
        setTimeout(() => {
          verifyActiveProviderHeartbeat(id, updated);
        }, 150);
      }
      return updated;
    });
  };

  // Change Provider
  const handleChangeProvider = (id: ProviderType) => {
    setActiveProvider(id);
    localStorage.setItem('imagineforge_active_provider_id', id);
    showToast(`Active studio backend changed to ${id.toUpperCase()}`, 'info');

    // Check if selecting API-only provider and currently on an unsupported tab, force transition
    const requestedMode = activeTab === 'image' ? 't2i' : activeTab === 'inpaint' ? 'inpaint' : 't2v';
    const validation = validateProviderSelection(id, requestedMode);
    if (!validation.allowed) {
      setActiveTab('image');
      showToast(validation.reason || `Switched to Imagine Studio.`, 'info');
    }

    setTimeout(() => {
      verifyActiveProviderHeartbeat(id, providerConfigs);
    }, 150);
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
      showToast(err.message || 'Generation failed. Please verify your selected API provider endpoint and token key in settings.', 'error');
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
            <span className="text-sm font-black tracking-widest text-white uppercase flex items-center gap-1.5">
              IMAGINEFORGE <span className="text-[10px] text-cyan-400 font-mono tracking-normal bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-800/30 uppercase">Uncensored</span>
            </span>
          </div>
        </div>

        {/* Tab categories switching Navigation */}
        <nav className="hidden md:flex bg-black/40 p-1 rounded-xl border border-white/5 text-[11px] font-bold uppercase tracking-wider">
          <button
            onClick={() => handleTabClick('image')}
            className={`px-4 py-1.5 rounded-lg flex items-center space-x-2 transition-all duration-200 cursor-pointer ${
              activeTab === 'image' 
                ? 'bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 font-bold' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Imagine (T2I / I2I)</span>
          </button>

          <button
            onClick={() => handleTabClick('inpaint')}
            className={`px-4 py-1.5 rounded-lg flex items-center space-x-2 transition-all duration-200 cursor-pointer ${
              activeTab === 'inpaint' 
                ? 'bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 font-bold' 
                : shouldTriggerRestrictedUi(activeProvider)
                  ? 'opacity-25 cursor-not-allowed text-gray-600'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            disabled={shouldTriggerRestrictedUi(activeProvider)}
            title={shouldTriggerRestrictedUi(activeProvider) ? `${activeProvider.toUpperCase()} is API-only. Inpainting is disabled.` : 'Edit / Inpaint Base Canvas'}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span>Edit / Inpaint</span>
          </button>

          <button
            onClick={() => handleTabClick('video')}
            className={`px-4 py-1.5 rounded-lg flex items-center space-x-2 transition-all duration-200 cursor-pointer ${
              activeTab === 'video' 
                ? 'bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 font-bold' 
                : shouldTriggerRestrictedUi(activeProvider)
                  ? 'opacity-25 cursor-not-allowed text-gray-600'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            disabled={shouldTriggerRestrictedUi(activeProvider)}
            title={shouldTriggerRestrictedUi(activeProvider) ? `${activeProvider.toUpperCase()} is API-only. Video Studio is disabled.` : 'Video Generation'}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video Studio</span>
          </button>
        </nav>

        {/* Right tools (Status indicator + settings entry) */}
        <div className="flex items-center space-x-5">
          {/* Dynamic Provider Status Indicator */}
          <div 
            onClick={() => verifyActiveProviderHeartbeat(activeProvider, providerConfigs)}
            className="group hidden sm:flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 cursor-pointer hover:bg-white/10 transition-all select-none"
            title={`${providerConfigs[activeProvider]?.name || activeProvider} pulse heartbeat checker. Click to verify again.`}
          >
            {isTestingConnection ? (
              <RefreshCw className="w-3 h-3 text-[#00f0ff] animate-spin" />
            ) : providerConfigs[activeProvider]?.status === 'connected' ? (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            ) : providerConfigs[activeProvider]?.status === 'error' ? (
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-amber-400" />
            )}
            <span className="text-[10px] font-semibold uppercase tracking-tight">
              {activeProvider.toUpperCase()}:{' '}
              <span className={
                providerConfigs[activeProvider]?.status === 'connected' 
                  ? 'text-emerald-400 font-bold' 
                  : providerConfigs[activeProvider]?.status === 'error' 
                    ? 'text-red-400 font-bold' 
                    : 'text-amber-400 font-bold'
              }>
                {isTestingConnection ? 'Testing...' : providerConfigs[activeProvider]?.status === 'connected' ? 'CONNECTED' : providerConfigs[activeProvider]?.status === 'error' ? 'OFFLINE' : 'PENDING'}
              </span>
            </span>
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
              defaultAspect={defaultAspect}
              defaultWidth={defaultWidth}
              defaultHeight={defaultHeight}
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
                    Secure API Model Engine Active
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

                  {/* Dynamic stream logs from API adapters */}
                  <p className="text-[11px] font-mono text-cyan-400/80 mt-4 h-8 flex items-center text-center line-clamp-1 italic px-2">
                    {progress.message || 'Dispatching uncensored core payload to API models...'}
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
            defaultAspect={defaultAspect}
            defaultWidth={defaultWidth}
            defaultHeight={defaultHeight}
            onSaveDefaults={handleSaveDefaults}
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
          onClick={() => handleTabClick('image')}
          className={`flex flex-col items-center space-y-1 ${activeTab === 'image' ? 'text-[#00f0ff]' : 'text-gray-500'}`}
        >
          <ImageIcon className="w-4.5 h-4.5" />
          <span>Imagine</span>
        </button>
        <button
          onClick={() => handleTabClick('inpaint')}
          className={`flex flex-col items-center space-y-1 ${
            activeTab === 'inpaint' 
              ? 'text-[#00f0ff]' 
              : shouldTriggerRestrictedUi(activeProvider)
                ? 'opacity-20 cursor-not-allowed text-gray-700'
                : 'text-gray-500 hover:text-white'
          }`}
          disabled={shouldTriggerRestrictedUi(activeProvider)}
        >
          <Paintbrush className="w-4.5 h-4.5" />
          <span>Inpaint</span>
        </button>
        <button
          onClick={() => handleTabClick('video')}
          className={`flex flex-col items-center space-y-1 ${
            activeTab === 'video' 
              ? 'text-[#00f0ff]' 
              : shouldTriggerRestrictedUi(activeProvider)
                ? 'opacity-20 cursor-not-allowed text-gray-700'
                : 'text-gray-500 hover:text-white'
          }`}
          disabled={shouldTriggerRestrictedUi(activeProvider)}
        >
          <Film className="w-4.5 h-4.5" />
          <span>Video</span>
        </button>
      </footer>
    </div>
  );
}
