/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  X, 
  Settings, 
  Settings2, 
  Check, 
  AlertCircle, 
  Activity, 
  HelpCircle, 
  Save, 
  Terminal,
  Cpu,
  CloudLightning,
  Key,
  Globe,
  Shuffle,
  Sparkles
} from 'lucide-react';
import { ProviderType, ProviderConfig } from '../types';
import { testAdapterConnection } from '../providers';
import { motion } from 'motion/react';

interface SettingsDrawerProps {
  configs: Record<ProviderType, ProviderConfig>;
  activeProviderId: ProviderType;
  onChangeProvider: (id: ProviderType) => void;
  onUpdateConfig: (id: ProviderType, update: Partial<ProviderConfig>) => void;
  defaultAspect: '1:1' | '16:9' | '9:16' | '4:3';
  defaultWidth: number;
  defaultHeight: number;
  onSaveDefaults: (aspect: '1:1' | '16:9' | '9:16' | '4:3', width: number, height: number) => void;
  onClose: () => void;
}

export default function SettingsDrawer({
  configs,
  activeProviderId,
  onChangeProvider,
  onUpdateConfig,
  defaultAspect,
  defaultWidth,
  defaultHeight,
  onSaveDefaults,
  onClose
}: SettingsDrawerProps) {
  const [testingId, setTestingId] = useState<ProviderType | null>(null);
  const [testResult, setTestResult] = useState<{ id: ProviderType; success: boolean; message: string } | null>(null);

  // Workflow template editing helpers
  const [editingWorkflowId, setEditingWorkflowId] = useState<ProviderType | null>(null);
  const [workflowOverrides, setWorkflowOverrides] = useState<Record<string, string>>({});

  const handleTestConnection = async (id: ProviderType) => {
    const config = configs[id];
    setTestingId(id);
    setTestResult(null);

    const result = await testAdapterConnection(id, config.url, config.apiKey);

    setTestingId(null);
    setTestResult({
      id,
      success: result.success,
      message: result.message
    });

    onUpdateConfig(id, {
      status: result.success ? 'connected' : 'error',
      errorMessage: result.success ? undefined : result.message,
      isConfigured: true
    });
  };

  const handleSaveWorkflowOverride = (providerId: ProviderType, mode: string, value: string) => {
    try {
      if (value.trim()) {
        JSON.parse(value); // validate JSON
      }
      onUpdateConfig(providerId, {
        [`${mode}Workflow`]: value || undefined
      });
      alert('Workflow template saved successfully! Values will be injected programmatically.');
    } catch (e: any) {
      alert(`Invalid JSON: ${e.message}`);
    }
  };

  return (
    <div id="settings_drawer_overlay" className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex justify-end">
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 220 }}
        className="w-full max-w-xl glass border-l border-[#00f0ff]/25 h-full p-6 flex flex-col justify-between overflow-y-auto"
      >
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center space-x-2.5">
              <Settings className="w-5 h-5 text-[#00f0ff] animate-spin" style={{ animationDuration: '6s' }} />
              <div>
                <h2 className="text-sm font-semibold tracking-wider text-white uppercase font-sans">
                  System Settings
                </h2>
                <p className="text-[10px] text-cyan-400 font-mono uppercase tracking-wide">Direct Uncensored Model Studio Router</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/5 rounded-lg text-gray-400 hover:text-white transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Provider Selecting Cards */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 font-sans">
              Select Active Studio Engine
            </h3>

            <div className="grid grid-cols-1 gap-3">
              {(Object.values(configs)).map((config) => {
                const isActive = activeProviderId === config.id;
                return (
                  <div
                    key={config.id}
                    className={`relative p-4 rounded-xl border transition-all ${
                      isActive 
                        ? 'bg-[#00f0ff]/5 border-[#00f0ff]/40 shadow-sm' 
                        : 'bg-[#0d0d17]/40 border-white/5 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3" onClick={() => onChangeProvider(config.id)}>
                        <div className={`p-2.5 rounded-lg transition-all ${isActive ? 'bg-[#00f0ff]/15 text-[#00f0ff]' : 'bg-white/5 text-gray-400'}`}>
                          {config.id === 'fal' && <CloudLightning className="w-4 h-4" />}
                          {config.id === 'replicate' && <Globe className="w-4 h-4" />}
                          {config.id === 'custom' && <Terminal className="w-4 h-4" />}
                          {config.id === 'xai' && <Sparkles className="w-4 h-4 text-amber-400" />}
                          {config.id === 'cloudflare' && <CloudLightning className="w-4 h-4 text-[#00f0ff]" />}
                        </div>
                        <div className="cursor-pointer text-left">
                          <h4 className="text-xs font-semibold text-white tracking-wide">{config.name}</h4>
                          <p className="text-[10px] text-gray-400 line-clamp-1 mt-0.5">{config.url}</p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        {config.status === 'connected' && (
                          <span className="flex items-center px-2 py-0.5 rounded-full text-[9px] bg-green-500/10 text-green-400 font-semibold uppercase tracking-wider border border-green-500/20">
                            <Check className="w-2.5 h-2.5 mr-0.5" /> Ready
                          </span>
                        )}
                        {config.status === 'error' && (
                          <span className="flex items-center px-2 py-0.5 rounded-full text-[9px] bg-red-500/10 text-red-400 font-semibold uppercase tracking-wider border border-red-500/20">
                            <AlertCircle className="w-2.5 h-2.5 mr-0.5" /> Error
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Parameter configure entries */}
                    <div className="mt-4 border-t border-white/5 pt-3 space-y-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-widest mb-1">
                          API URL Endpoint
                        </label>
                        <input
                          type="text"
                          value={config.url}
                          onChange={(e) => onUpdateConfig(config.id, { url: e.target.value })}
                          className="w-full bg-black/45 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 focus:outline-none focus:border-[#00f0ff]/40 font-mono"
                           placeholder={
                            config.id === 'xai'
                              ? 'https://api.x.ai/v1'
                              : config.id === 'cloudflare'
                              ? 'https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/run/@cf/bytedance/stable-diffusion-xl-lightning'
                              : 'https://api.example.com'
                          }
                        />
                        {config.id === 'xai' && (
                          <p className="text-[9px] text-gray-500 mt-1 font-sans">
                            Uses standard <span className="text-[#00f0ff]">grok-2-image-gen</span>. Handshake route verifies your token key at <span className="font-mono">/v1/models</span>.
                          </p>
                        )}
                        {config.id === 'cloudflare' && (
                          <p className="text-[9px] text-gray-500 mt-1 font-sans">
                            Replace <span className="font-bold text-gray-400">YOUR_ACCOUNT_ID</span> with your account hash. You can also specify any custom AI gateway route!
                          </p>
                        )}
                      </div>

                      <div>
                        {config.id === 'xai' ? (
                          <div className="space-y-1.5 text-left">
                            <label className="block text-[10px] font-bold text-amber-500 uppercase tracking-widest">
                              🔑 xAI Grok API Secret
                            </label>
                            <input
                              type="password"
                              value={config.apiKey || ''}
                              onChange={(e) => onUpdateConfig(config.id, { apiKey: e.target.value })}
                              className="w-full bg-amber-500/5 hover:bg-amber-500/10 border border-amber-500/20 hover:border-amber-500/35 rounded-lg px-3 py-2 text-xs text-amber-200 focus:outline-none focus:border-amber-400 font-mono tracking-widest"
                              placeholder="sk-xai-xxxxxxxxxxxxxxxxxxxx"
                            />
                          </div>
                        ) : config.id === 'cloudflare' ? (
                          <div className="space-y-1.5 text-left">
                            <label className="block text-[10px] font-bold text-[#00f0ff] uppercase tracking-widest">
                              🔑 Cloudflare API Token Key
                            </label>
                            <input
                              type="password"
                              value={config.apiKey || ''}
                              onChange={(e) => onUpdateConfig(config.id, { apiKey: e.target.value })}
                              className="w-full bg-[#00f0ff]/5 hover:bg-[#00f0ff]/10 border border-[#00f0ff]/20 hover:border-[#00f0ff]/35 rounded-lg px-3 py-2 text-xs text-cyan-200 focus:outline-none focus:border-cyan-400 font-mono tracking-widest"
                              placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                            />
                          </div>
                        ) : (
                          <div className="text-left">
                            <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-widest mb-1">
                              API token / secrets
                            </label>
                            <input
                              type="password"
                              value={config.apiKey || ''}
                              onChange={(e) => onUpdateConfig(config.id, { apiKey: e.target.value })}
                              className="w-full bg-black/45 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-300 focus:outline-none focus:border-[#00f0ff]/40 font-mono"
                              placeholder="Enter Cloud API Token Key"
                            />
                          </div>
                        )}
                      </div>

                      {/* Action buttons inside drawer cards */}
                      <div className="flex justify-between items-center pt-1.5">
                        <button
                          onClick={() => handleTestConnection(config.id)}
                          disabled={testingId === config.id}
                          className="px-3 py-1.5 bg-white/5 border border-white/10 hover:bg-white/10 rounded-lg text-[10px] font-semibold text-gray-200 flex items-center space-x-1.5 transition-all"
                        >
                          {testingId === config.id ? (
                            <>
                              <Activity className="w-3 h-3 animate-pulse text-[#00f0ff]" />
                              <span>Handshaking...</span>
                            </>
                          ) : (
                            <>
                              <Activity className="w-3 h-3" />
                              <span>Verify Connection</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Active Test Status */}
                      {testResult && testResult.id === config.id && (
                        <div className={`p-2.5 rounded-lg text-[10px] leading-normal font-mono border ${
                          testResult.success 
                            ? 'bg-green-500/5 border-green-500/10 text-green-400' 
                            : 'bg-red-500/5 border-red-500/10 text-red-400'
                        }`}>
                          {testResult.message}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Default generation presets configuration panel */}
          <div className="space-y-4 pt-6 border-t border-white/10">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 font-sans flex items-center space-x-2">
              <Settings2 className="w-4 h-4 text-[#00f0ff]" />
              <span>Default Generation Presets</span>
            </h3>
            
            <div className="bg-[#0d0d17]/40 border border-white/5 rounded-xl p-4 space-y-4">
              {/* Aspect Ratio option selection */}
              <div className="space-y-1.5 text-left">
                <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-widest">
                  Default Aspect Ratio
                </label>
                <div className="grid grid-cols-4 gap-1.5 bg-black/45 p-1 rounded-xl border border-white/5">
                  {(['1:1', '16:9', '9:16', '4:3'] as const).map((asp) => (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => {
                        let w = 1024;
                        let h = 1024;
                        if (asp === '16:9') { w = 1216; h = 688; }
                        else if (asp === '9:16') { w = 688; h = 1216; }
                        else if (asp === '4:3') { w = 1024; h = 768; }
                        onSaveDefaults(asp, w, h);
                      }}
                      className={`py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        defaultAspect === asp 
                          ? 'bg-[#00f0ff]/15 text-[#00f0ff] border border-[#00f0ff]/20' 
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      {asp}
                    </button>
                  ))}
                </div>
              </div>

              {/* Resolution options selector */}
              <div className="space-y-1.5 text-left">
                <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-widest">
                  Default Image Resolution
                </label>
                <select
                  value={`${defaultWidth}x${defaultHeight}`}
                  onChange={(e) => {
                    const [w, h] = e.target.value.split('x').map(Number);
                    onSaveDefaults(defaultAspect, w, h);
                  }}
                  className="w-full bg-black/45 border border-white/5 rounded-lg px-2.5 py-1.5 text-gray-300 focus:outline-none focus:border-[#00f0ff]/40 text-xs"
                >
                  {defaultAspect === '1:1' && (
                    <>
                      <option value="1024x1024">1024 × 1024 px (FLUX Standard / High)</option>
                      <option value="768x768">768 × 768 px (Medium Scale)</option>
                      <option value="512x512">512 × 512 px (Low Res / Rapid)</option>
                    </>
                  )}
                  {defaultAspect === '16:9' && (
                    <>
                      <option value="1216x688">1216 × 688 px (Cinema High)</option>
                      <option value="1024x576">1024 × 576 px (Cinema Standard)</option>
                    </>
                  )}
                  {defaultAspect === '9:16' && (
                    <>
                      <option value="688x1216">688 × 1216 px (Portrait High)</option>
                      <option value="576x1024">576 × 1024 px (Portrait Standard)</option>
                    </>
                  )}
                  {defaultAspect === '4:3' && (
                    <>
                      <option value="1024x768">1024 × 768 px (Aesthetic High)</option>
                      <option value="800x600">800 × 600 px (Aesthetic Standard)</option>
                    </>
                  )}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Closing notes */}
        <div className="pt-6 border-t border-white/10 text-center text-[10px] text-gray-500 leading-normal">
          <p className="mt-1 text-cyan-400/80 font-mono tracking-wider text-[9px] uppercase">⚡ Secure Uncensored API Tunnel Activated ⚡</p>
        </div>
      </motion.div>
    </div>
  );
}
