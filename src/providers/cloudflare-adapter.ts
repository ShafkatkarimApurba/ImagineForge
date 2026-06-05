/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';
import { safeFetch } from './proxy-fetch';

export class CloudflareAdapter implements ProviderAdapter {
  id = 'cloudflare' as const;
  name = 'Cloudflare AI / Gateway';

  async testConnection(url: string, apiKey?: string): Promise<{ success: boolean; message: string }> {
    if (!apiKey) {
      return { success: false, message: 'Cloudflare API Token key is required.' };
    }
    if (!url || url.includes('YOUR_ACCOUNT_ID')) {
      return { success: false, message: 'Please update settings with your actual Cloudflare Account ID/Endpoint.' };
    }

    try {
      // Test with a lightweight model execution or connection verify
      // Let's send a request and see if we get a response (even a 400 bad schema from Cloudflare is a success of token auth)
      const response = await safeFetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: { prompt: 'handshake' },
      });
      
      if (response.ok || response.status === 400 || response.status === 422) {
        return { 
          success: true, 
          message: `Connection successful! Cloudflare gateway responded with status: ${response.status} ${response.statusText}` 
        };
      } else {
        return { 
          success: false, 
          message: `Cloudflare responded with error code: ${response.status} - check your account ID and Token.` 
        };
      }
    } catch (err: any) {
      return { 
        success: false, 
        message: `Cloudflare connection failed: ${err.message}. If using local proxy or AI Gateway, make sure CORS headers are configured.` 
      };
    }
  }

  async generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string },
    onProgress: (p: GenerationProgress) => void
  ): Promise<MediaItem> {
    if (!config.apiKey) {
      throw new Error('Cloudflare Bearer Token is required in Settings.');
    }
    if (!config.url || config.url.includes('YOUR_ACCOUNT_ID')) {
      throw new Error('Please configure a valid Cloudflare API URL containing your unique Account ID.');
    }

    onProgress({ status: 'starting', percent: 20, message: 'Dispatching request to Cloudflare Workers AI context...' });

    try {
      const payload: any = {
        prompt: params.prompt,
        num_steps: params.steps || 20,
        guidance: params.cfg || 7.5,
        seed: params.seed || Math.floor(Math.random() * 1000000)
      };

      // Add standard model settings if applicable
      if (params.negativePrompt) {
        payload.negative_prompt = params.negativePrompt;
      }
      if (params.width) {
        payload.width = params.width;
      }
      if (params.height) {
        payload.height = params.height;
      }

      onProgress({ status: 'generating', percent: 50, message: 'Cloudflare rendering image pipeline...' });

      const response = await safeFetch(config.url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: payload,
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Cloudflare AI failed (${response.status}): ${errText}`);
      }

      onProgress({ status: 'generating', percent: 85, message: 'Extracting rendered image stream...' });

      // Identify whether response is JSON (like AI Gateway proxy/replicate standard) or raw binary stream
      const contentType = response.headers.get('content-type') || '';
      let outputUrl = '';

      if (contentType.includes('application/json')) {
        const resJson = await response.json();
        if (resJson.result && resJson.result.image) {
          outputUrl = `data:image/png;base64,${resJson.result.image}`;
        } else if (resJson.image) {
          outputUrl = resJson.image;
        } else if (resJson.data && Array.isArray(resJson.data) && resJson.data[0]) {
          outputUrl = resJson.data[0].url || resJson.data[0].b64_json;
        } else if (resJson.result && typeof resJson.result === 'string') {
          outputUrl = resJson.result;
        } else {
          throw new Error(`Failed to parse image from Cloudflare JSON schema: ${JSON.stringify(resJson).slice(0, 200)}`);
        }
      } else {
        // Standard Workers AI outputs image binary buffer directly
        const blob = await response.blob();
        outputUrl = await this.blobToBase64(blob);
      }

      onProgress({ status: 'success', percent: 100, message: 'Cloudflare generation completed!' });

      return this.createMediaItem(outputUrl, mode, params);
    } catch (err: any) {
      console.error('Cloudflare worker AI task failed:', err);
      throw err;
    }
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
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
