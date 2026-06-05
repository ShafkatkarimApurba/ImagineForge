/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';
import { safeFetch } from './proxy-fetch';

export class FalAdapter implements ProviderAdapter {
  id = 'fal' as const;
  name = 'Fal.ai (Cloud Studio)';

  async testConnection(url: string, apiKey?: string): Promise<{ success: boolean; message: string }> {
    const activeApiKey = apiKey || (typeof process !== 'undefined' && process.env && (process.env.FAL_API_KEY || process.env.FAL_KEY)) || '';
    if (!activeApiKey) {
      return { success: false, message: 'FAL API Key is required to connect to Fal Cloud Studio.' };
    }
    try {
      const response = await safeFetch('https://queue.fal.run/fal-ai/flux/dev/v2/history?limit=1', {
        headers: {
          'Authorization': `Key ${activeApiKey}`,
          'Content-Type': 'application/json',
        }
      });
      if (response.ok) {
        return { success: true, message: 'Authentication handshake completed! Fal.ai has authorized this instance.' };
      } else {
        return { success: false, message: `Fal.ai returned status: ${response.status} - Access denied. Run check on API Key.` };
      }
    } catch (err: any) {
      return { success: false, message: `FAL Cloud query failed: ${err.message}` };
    }
  }

  async generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string },
    onProgress: (p: GenerationProgress) => void
  ): Promise<MediaItem> {
    const activeApiKey = config.apiKey || (typeof process !== 'undefined' && process.env && (process.env.FAL_API_KEY || process.env.FAL_KEY)) || '';
    if (!activeApiKey) {
      throw new Error('FAL Cloud requests require a valid FAL API Key in settings.');
    }

    onProgress({ status: 'starting', percent: 10, message: 'Connecting to Fal.ai Cloud Queue...' });

    // Determine Fal Endpoints based on mode
    let endpoint = 'fal-ai/flux/dev';
    let payload: any = {};

    if (mode === 't2i') {
      endpoint = 'fal-ai/flux/dev';
      payload = {
        prompt: params.prompt,
        image_size: { width: params.width, height: params.height },
        num_inference_steps: params.steps,
        guidance_scale: params.cfg,
        seed: params.seed || Math.floor(Math.random() * 1000000),
        enable_safety_checker: false
      };
    } else if (mode === 'i2i') {
      endpoint = 'fal-ai/flux/dev/image-to-image';
      payload = {
        prompt: params.prompt,
        image_url: params.initImage,
        strength: params.denoise,
        image_size: { width: params.width, height: params.height },
        num_inference_steps: params.steps,
        seed: params.seed || Math.floor(Math.random() * 1000000),
        enable_safety_checker: false
      };
    } else if (mode === 'inpaint') {
      endpoint = 'fal-ai/flux/dev/inpaint';
      payload = {
        prompt: params.prompt,
        image_url: params.initImage,
        mask_url: params.maskImage,
        image_size: { width: params.width, height: params.height },
        num_inference_steps: params.steps,
        seed: params.seed || Math.floor(Math.random() * 1000000),
        enable_safety_checker: false
      };
    } else if (mode === 't2v') {
      endpoint = 'fal-ai/luma-dream-machine';
      payload = {
        prompt: params.prompt,
        aspect_ratio: params.width > params.height ? "16:9" : "1:1"
      };
      onProgress({ status: 'generating', percent: 20, message: 'Scheduling Luma Video Render...' });
    } else if (mode === 'i2v') {
      endpoint = 'fal-ai/luma-dream-machine/image-to-video';
      payload = {
        prompt: params.prompt,
        image_url: params.initImage
      };
    }

    try {
      // 1. Submit to queue
      const subRes = await safeFetch(`https://queue.fal.run/${endpoint}`, {
        method: 'POST',
        headers: {
          'Authorization': `Key ${activeApiKey}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: payload
      });

      if (!subRes.ok) {
        const text = await subRes.text();
        throw new Error(`Fal Queue Error: ${subRes.status} - ${text}`);
      }

      onProgress({ status: 'generating', percent: 30, message: 'Fal.ai queue slot reserved. Starting render loop...' });
      
      const queueObj = await subRes.json();
      const requestId = queueObj.request_id;

      if (!requestId && queueObj.images && queueObj.images[0]) {
        // Instant response bypasses queue
        const match = queueObj.images[0];
        onProgress({ status: 'success', percent: 100, message: 'Complete!' });
        return this.createMediaItem(match.url, mode, params, 'image');
      }

      // 2. Poll progress queue
      let isCompleted = false;
      let finalData: any = null;
      let checkAttempts = 0;

      while (!isCompleted && checkAttempts < 100) {
        checkAttempts++;
        const statusRes = await safeFetch(`https://queue.fal.run/${endpoint}/requests/${requestId}`, {
          headers: { 'Authorization': `Key ${activeApiKey}` }
        });

        if (statusRes.ok) {
          const statusObj = await statusRes.json();
          const statusVal = statusObj.status;

          if (statusVal === 'IN_PROGRESS' || statusVal === 'IN_QUEUE') {
            const queuePos = statusObj.queue_position || 0;
            const progressVal = Math.min(30 + checkAttempts * 2, 95);
            onProgress({
              status: 'generating',
              percent: progressVal,
              message: statusVal === 'IN_QUEUE' 
                ? `Queued in Fal Cloud... position ${queuePos}` 
                : `Fal Cloud Processing... rendering frames.`
            });
          } else if (statusVal === 'COMPLETED') {
            isCompleted = true;
            finalData = statusObj.logs || statusObj;
            // Fetch final result
            const resData = await safeFetch(`https://queue.fal.run/${endpoint}/requests/${requestId}/status`, {
              headers: { 'Authorization': `Key ${activeApiKey}` }
            });
            const actualResult = await resData.json();
            
            // Extract URL (can be images or video file)
            let resultUrl = '';
            let fileType: 'image' | 'video' = 'image';

            if (actualResult.images && actualResult.images[0]) {
              resultUrl = actualResult.images[0].url;
            } else if (actualResult.video) {
              resultUrl = actualResult.video.url;
              fileType = 'video';
            } else if (actualResult.output) {
              resultUrl = actualResult.output.url;
            }

            if (!resultUrl) {
              throw new Error('Fal rendering completed successfully, but output artifacts structure could not be retrieved.');
            }

            onProgress({ status: 'success', percent: 100, message: 'Rendering complete!' });
            return this.createMediaItem(resultUrl, mode, params, fileType);
          } else if (statusVal === 'FAILED') {
            throw new Error(`Fal generation failed: ${statusObj.error || 'Unknown Cloud scheduler mismatch'}`);
          }
        }
        await new Promise(r => setTimeout(r, 2000));
      }

      throw new Error('Fal request polling limit reached. Check is required on Fal Cloud portal for billing/limits.');
    } catch (err: any) {
      console.error('Fal call error:', err);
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
      supportedModes: ['t2i', 'i2i', 'inpaint', 't2v', 'i2v'] as GenerationMode[],
      hasProgressSupport: true,
    };
  }
}
