/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';
import { safeFetch } from './proxy-fetch';

export class ReplicateAdapter implements ProviderAdapter {
  id = 'replicate' as const;
  name = 'Replicate (Cloud Studio)';

  async testConnection(url: string, apiKey?: string): Promise<{ success: boolean; message: string }> {
    if (!apiKey) {
      return { success: false, message: 'Replicate API Token is required to connect to Replicate Cloud Studio.' };
    }
    try {
      // Small verification command to Replicate models API
      const response = await safeFetch('https://api.replicate.com/v1/collections/featured', {
        headers: {
          'Authorization': `Token ${apiKey}`,
          'Content-Type': 'application/json',
        }
      });
      if (response.ok) {
        return { success: true, message: 'Authentication handshake completed! Replicate has successfully authorized this client.' };
      } else {
        return { success: false, message: `Replicate returned code: ${response.status} - Invalid token or access denied.` };
      }
    } catch (err: any) {
      return { success: false, message: `Replicate cloud test failed: ${err.message}` };
    }
  }

  async generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string },
    onProgress: (p: GenerationProgress) => void
  ): Promise<MediaItem> {
    if (!config.apiKey) {
      throw new Error('Replicate Cloud requests require a valid Replicate API Token in settings.');
    }

    onProgress({ status: 'starting', percent: 10, message: 'Submitting prediction to Replicate...' });

    // Default model targets (e.g. Flux-schnell, SDXL, Stable Video Diffusion)
    let versionId = "suno-ai/bark"; // Fallback placeholder
    let inputPayload: any = {};

    if (mode === 't2i') {
      // black-forest-labs/flux-schnell
      versionId = "black-forest-labs/flux-schnell";
      inputPayload = {
        prompt: params.prompt,
        width: params.width,
        height: params.height,
        num_inference_steps: params.steps || 4,
        guidance_scale: params.cfg || 3.5,
        seed: params.seed
      };
    } else if (mode === 'i2i') {
      versionId = "stability-ai/sdxl";
      inputPayload = {
        prompt: params.prompt,
        image: params.initImage,
        prompt_strength: params.denoise,
        width: params.width,
        height: params.height,
        num_inference_steps: params.steps || 30
      };
    } else if (mode === 'inpaint') {
      versionId = "stability-ai/sdxl-inpaint-only";
      inputPayload = {
        prompt: params.prompt,
        image: params.initImage,
        mask: params.maskImage,
        num_inference_steps: params.steps || 30
      };
    } else if (mode === 't2v') {
      versionId = "lucataco/luma-dream-machine";
      inputPayload = {
        prompt: params.prompt
      };
    } else if (mode === 'i2v') {
      versionId = "stability-ai/stable-video-diffusion";
      inputPayload = {
        input_image: params.initImage,
        video_length: "14_frames_with_svd"
      };
    }

    try {
      // Convert standard models to version mappings if resolving fully via public route
      // Replicate uses models/model_name/predictions, or version hashes
      const modelSlug = versionId.includes('/') ? versionId : `models/${versionId}`;
      const submitEndpoint = `https://api.replicate.com/v1/predictions`;

      const response = await safeFetch(submitEndpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Token ${config.apiKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'wait=5' // block for 5 seconds for rapid generations
        },
        body: {
          version: versionId.includes('/') ? undefined : versionId, // some workflows require direct model string
          model: versionId.includes('/') ? versionId : undefined,
          input: inputPayload
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Replicate API Error: ${response.status} - ${errorText}`);
      }

      const prediction = await response.json();
      let predictionId = prediction.id;

      if (prediction.status === 'succeeded') {
        const output = prediction.output;
        const resultUrl = Array.isArray(output) ? output[0] : output;
        onProgress({ status: 'success', percent: 100, message: 'Complete!' });
        return this.createMediaItem(resultUrl, mode, params, mode.endsWith('v') ? 'video' : 'image');
      }

      onProgress({ status: 'generating', percent: 25, message: 'Replicate prediction queued. Awaiting cloud GPU allocation...' });

      let isDone = false;
      let checkCount = 0;
      const maxChecks = 120; // 4 minutes

      while (!isDone && checkCount < maxChecks) {
        checkCount++;
        const pollRes = await safeFetch(`https://api.replicate.com/v1/predictions/${predictionId}`, {
          headers: {
            'Authorization': `Token ${config.apiKey}`
          }
        });

        if (pollRes.ok) {
          const pollData = await pollRes.json();
          const pStatus = pollData.status;

          if (pStatus === 'starting' || pStatus === 'processing') {
            const stepsLog = pollData.logs || '';
            const progressVal = Math.min(25 + checkCount * 2.5, 95);
            onProgress({
              status: 'generating',
              percent: progressVal,
              message: pStatus === 'starting' 
                ? 'Replicate Cloud is booting GPU session...' 
                : 'Replicate KSampler rendering active frames...'
            });
          } else if (pStatus === 'succeeded') {
            isDone = true;
            const output = pollData.output;
            const resultUrl = Array.isArray(output) ? output[0] : output;
            if (!resultUrl) {
              throw new Error('Replicate finished successfully, but could not locate output item matrix.');
            }
            onProgress({ status: 'success', percent: 100, message: 'Successfully generated!' });
            return this.createMediaItem(resultUrl, mode, params, mode.endsWith('v') ? 'video' : 'image');
          } else if (pStatus === 'failed' || pStatus === 'canceled') {
            throw new Error(`Replicate prediction failed: ${pollData.error || 'User cancelled or pipeline mismatch.'}`);
          }
        }

        await new Promise(r => setTimeout(r, 2000));
      }

      throw new Error('Replicate polling time limit exceeded. Please check your Replicate account console logs.');
    } catch (err: any) {
      console.error('Replicate call error:', err);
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
