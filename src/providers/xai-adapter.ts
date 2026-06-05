/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';
import { safeFetch } from './proxy-fetch';

export class XAIAdapter implements ProviderAdapter {
  id = 'xai' as const;
  name = 'xAI Grok (Cloud Studio)';

  async testConnection(url: string, apiKey?: string): Promise<{ success: boolean; message: string }> {
    if (!apiKey) {
      return { success: false, message: 'xAI API Key is required to connect to Grok studio.' };
    }
    const resolvedUrl = url || 'https://api.x.ai/v1';
    try {
      // Test the endpoint via calling a quick retrieve/list models or a lightweight ping
      const response = await safeFetch(`${resolvedUrl.replace(/\/$/, '')}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        }
      });
      
      if (response.ok) {
        return { success: true, message: 'Handshake successful! xAI API accepted this token.' };
      } else {
        const text = await response.text();
        return { success: false, message: `xAI API returned status ${response.status}: ${text || 'Access Denied'}` };
      }
    } catch (err: any) {
      return { success: false, message: `xAI handshake route rejected: ${err.message}` };
    }
  }

  async generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string },
    onProgress: (p: GenerationProgress) => void
  ): Promise<MediaItem> {
    if (!config.apiKey) {
      throw new Error('xAI API Key is required in settings to run Grok Studio.');
    }

    onProgress({ status: 'starting', percent: 20, message: 'Initiating xAI Grok Studio generation request...' });

    const baseUrl = (config.url || 'https://api.x.ai/v1').replace(/\/$/, '');
    // Standard xAI / OpenAI image generation endpoint
    const endpoint = `${baseUrl}/images/generations`;

    try {
      const requestBody = {
        model: "grok-2-image-gen",
        prompt: params.prompt,
        n: 1,
        size: `${params.width || 1024}x${params.height || 1024}`,
        response_format: "url"
      };

      const response = await safeFetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: requestBody
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`xAI Studio returned error ${response.status}: ${errText}`);
      }

      onProgress({ status: 'generating', percent: 70, message: 'Synthesizing pixels using grok-2-image-gen...' });

      const resJson = await response.json();
      
      let outputUrl = '';
      if (resJson.data && Array.isArray(resJson.data) && resJson.data[0]) {
        outputUrl = resJson.data[0].url || resJson.data[0].b64_json;
      } else if (resJson.url) {
        outputUrl = resJson.url;
      }

      if (outputUrl && !outputUrl.startsWith('http') && !outputUrl.startsWith('data:')) {
        outputUrl = `data:image/png;base64,${outputUrl}`;
      }

      if (!outputUrl) {
        throw new Error(`Successfully generated on xAI, but could not parse output URL in schema: ${JSON.stringify(resJson)}`);
      }

      onProgress({ status: 'success', percent: 100, message: 'xAI generation complete!' });

      return this.createMediaItem(outputUrl, mode, params);
    } catch (err: any) {
      console.error('xAI generation task failed:', err);
      throw err;
    }
  }

  private createMediaItem(
    url: string,
    mode: GenerationMode,
    params: GenerationParams
  ): MediaItem {
    return {
      id: 'media_' + Math.random().toString(36).substr(2, 9),
      url,
      type: 'image',
      mode,
      provider: this.id,
      prompt: params.prompt,
      negativePrompt: params.negativePrompt,
      params: {
        width: params.width,
        height: params.height,
        steps: params.steps,
        cfg: params.cfg,
        denoise: params.denoise,
        seed: params.seed
      },
      createdAt: Date.now()
    };
  }

  getCapabilities() {
    return {
      supportedModes: ['t2i'] as GenerationMode[],
      hasProgressSupport: false,
    };
  }
}
