/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';
import { safeFetch } from './proxy-fetch';

export class CustomHTTPAdapter implements ProviderAdapter {
  id = 'custom' as const;
  name = 'Custom HTTP Endpoint';

  async testConnection(url: string, apiKey?: string): Promise<{ success: boolean; message: string }> {
    if (!url) {
      return { success: false, message: 'URL is required for Custom HTTP connection.' };
    }
    try {
      // Send a lightweight POST or GET validation ping to verify CORS and host availability
      const response = await safeFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'Authorization': `Bearer ${apiKey}` } : {}),
        },
        body: { prompt: "ping", test: true }
      });
      
      if (response.ok || response.status === 400 || response.status === 415 || response.status === 404) {
        return { 
          success: true, 
          message: `Host reachable! Status received: ${response.status} ${response.statusText}. CORS headers configured.` 
        };
      } else {
        return { 
          success: false, 
          message: `Host returned error response: ${response.status} ${response.statusText}` 
        };
      }
    } catch (err: any) {
      return { 
        success: false, 
        message: `Connection failed: ${err.message}. Ensure endpoint has CORS headers enabled for browser contexts (Access-Control-Allow-Origin: *).` 
      };
    }
  }

  async generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string },
    onProgress: (p: GenerationProgress) => void
  ): Promise<MediaItem> {
    if (!config.url) {
      throw new Error('Custom Endpoint URL is required in settings.');
    }

    onProgress({ status: 'starting', percent: 20, message: 'Posting generation request to custom URL...' });

    try {
      // Standard OpenAI structure, fallback to custom shape
      const requestBody = {
        prompt: params.prompt,
        negative_prompt: params.negativePrompt,
        width: params.width,
        height: params.height,
        steps: params.steps,
        n: 1,
        size: `${params.width}x${params.height}`,
        response_format: "url",
        mode: mode,
        init_image: params.initImage,
        mask_image: params.maskImage,
        strength: params.denoise,
        seed: params.seed
      };

      const response = await safeFetch(config.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.apiKey ? { 'Authorization': `Bearer ${config.apiKey}` } : {}),
        },
        body: requestBody
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Custom server returned ${response.status}: ${errText}`);
      }

      onProgress({ status: 'generating', percent: 60, message: 'Processing custom rendering pipelines...' });

      const resJson = await response.json();
      
      // Attempt generic extractions of image/output url from standard shapes
      let outputUrl = '';
      
      if (resJson.data && Array.isArray(resJson.data) && resJson.data[0]) {
        outputUrl = resJson.data[0].url || resJson.data[0].b64_json;
      } else if (resJson.url) {
        outputUrl = resJson.url;
      } else if (resJson.image) {
        outputUrl = resJson.image;
      } else if (resJson.output) {
        outputUrl = Array.isArray(resJson.output) ? resJson.output[0] : resJson.output;
      } else if (resJson.images && resJson.images[0]) {
        outputUrl = resJson.images[0];
      }

      // Check if base64 format returned
      if (outputUrl && !outputUrl.startsWith('http') && !outputUrl.startsWith('data:')) {
        outputUrl = `data:image/png;base64,${outputUrl}`;
      }

      if (!outputUrl) {
        throw new Error(`Successfully posted to custom endpoint, but could not parse result URL from JSON structure: ${JSON.stringify(resJson).slice(0, 200)}`);
      }

      onProgress({ status: 'success', percent: 100, message: 'Task finalized!' });

      return this.createMediaItem(outputUrl, mode, params, mode.endsWith('v') ? 'video' : 'image');
    } catch (err: any) {
      console.error('Custom HTTP request failed:', err);
      throw err;
    }
  }

  private createMediaItem(
    url: string,
    mode: GenerationMode,
    params: GenerationParams,
    type: 'image' | 'video'
  ): MediaItem {
    return {
      id: 'media_' + Math.random().toString(36).substr(2, 9),
      url,
      type,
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
      // Custom endpoints can technically claim to support all modes, but let's restrict to T2I and I2I by default
      supportedModes: ['t2i', 'i2i', 'inpaint'] as GenerationMode[],
      hasProgressSupport: false,
    };
  }
}
