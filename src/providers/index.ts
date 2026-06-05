/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { FalAdapter } from './fal-adapter';
import { ReplicateAdapter } from './replicate-adapter';
import { CustomHTTPAdapter } from './custom-http-adapter';
import { XAIAdapter } from './xai-adapter';
import { CloudflareAdapter } from './cloudflare-adapter';
import { ProviderType, GenerationMode } from '../types';

export const adapters: Record<ProviderType, ProviderAdapter> = {
  fal: new FalAdapter(),
  replicate: new ReplicateAdapter(),
  custom: new CustomHTTPAdapter(),
  xai: new XAIAdapter(),
  cloudflare: new CloudflareAdapter(),
};

/**
 * Checks if a provider has an API-only generation flow
 */
export function isApiOnlyProvider(id: ProviderType): boolean {
  return id === 'xai' || id === 'cloudflare';
}

/**
 * Identify if a provider should trigger the remote-only restricted UI state
 */
export function shouldTriggerRestrictedUi(id: ProviderType): boolean {
  return isApiOnlyProvider(id);
}

/**
 * Validates whether the requested generation mode is supported by the provider
 */
export function validateProviderSelection(
  provider: ProviderType,
  requestedMode: GenerationMode
): { allowed: boolean; reason?: string } {
  if (isApiOnlyProvider(provider)) {
    if (requestedMode !== 't2i') {
      const providerName = adapters[provider]?.name || provider;
      return {
        allowed: false,
        reason: `${providerName} is designed strictly for high-speed API-only image synthesis and supports only Text-to-Image (T2I) mode. Specialized inpainting, reference matrices, and temporal frames require Replicate or Fal.ai pipelines.`
      };
    }
  }
  return { allowed: true };
}

export function getProviderAdapter(id: ProviderType): ProviderAdapter {
  const adapter = adapters[id];
  if (!adapter) {
    throw new Error(`Provider adapter ${id} is not registered in ImagineForge.`);
  }
  return adapter;
}

export async function testAdapterConnection(
  id: ProviderType,
  url: string,
  apiKey?: string
): Promise<{ success: boolean; message: string }> {
  try {
    const adapter = getProviderAdapter(id);
    return await adapter.testConnection(url, apiKey);
  } catch (err: any) {
    return { success: false, message: `Could not load adapter: ${err.message}` };
  }
}
