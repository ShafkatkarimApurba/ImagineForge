/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';

export interface ProviderAdapter {
  id: string;
  name: string;
  testConnection(url: string, apiKey?: string): Promise<{ success: boolean; message: string }>;
  generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string; workflows?: Record<string, string> },
    onProgress: (progress: GenerationProgress) => void
  ): Promise<MediaItem>;
  getCapabilities(): {
    supportedModes: GenerationMode[];
    hasProgressSupport: boolean;
  };
}
