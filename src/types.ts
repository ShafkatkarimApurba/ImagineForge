/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ProviderType = 'fal' | 'replicate' | 'custom' | 'xai' | 'cloudflare';

export type GenerationMode = 't2i' | 'i2i' | 'inpaint' | 't2v' | 'i2v';

export interface ProviderConfig {
  id: ProviderType;
  name: string;
  url: string;
  apiKey?: string;
  status: 'idle' | 'connected' | 'error';
  errorMessage?: string;
  isConfigured: boolean;
  t2iWorkflow?: string;
  i2iWorkflow?: string;
  inpaintWorkflow?: string;
  t2vWorkflow?: string;
  i2vWorkflow?: string;
}

export interface GenerationParams {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  denoise: number;
  seed: number;
  initImage?: string; // base64 or URL
  maskImage?: string; // base64 or URL (black-and-white mask)
  videoStrength?: number; // Wan/Kling etc motion strength
  duration?: number; // frame duration or seconds
  presetModel?: string;
  batchSize?: number;
}

export interface MediaItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  mode: GenerationMode;
  provider: ProviderType;
  prompt: string;
  negativePrompt?: string;
  params: {
    width: number;
    height: number;
    steps?: number;
    cfg?: number;
    denoise?: number;
    seed?: number;
  };
  createdAt: number;
  isFavorite?: boolean;
}

export interface GenerationProgress {
  status: 'idle' | 'starting' | 'generating' | 'success' | 'error';
  percent: number;
  message?: string;
  previewUrl?: string;
  resultUrl?: string;
}
