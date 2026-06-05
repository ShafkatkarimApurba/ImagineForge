/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { ComfyUIAdapter } from './comfyui-adapter';
import { FalAdapter } from './fal-adapter';
import { ReplicateAdapter } from './replicate-adapter';
import { CustomHTTPAdapter } from './custom-http-adapter';
import { XAIAdapter } from './xai-adapter';
import { CloudflareAdapter } from './cloudflare-adapter';
import { ProviderType } from '../types';

export const adapters: Record<ProviderType, ProviderAdapter> = {
  comfyui: new ComfyUIAdapter(),
  fal: new FalAdapter(),
  replicate: new ReplicateAdapter(),
  custom: new CustomHTTPAdapter(),
  xai: new XAIAdapter(),
  cloudflare: new CloudflareAdapter(),
};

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
