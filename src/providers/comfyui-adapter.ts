/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderAdapter } from './provider-interface';
import { GenerationMode, GenerationParams, MediaItem, GenerationProgress } from '../types';

export class ComfyUIAdapter implements ProviderAdapter {
  id = 'comfyui' as const;
  name = 'ComfyUI (Local Studio)';

  // Helper to convert base64 image data to a readable File/Blob and upload it to ComfyUI
  private async uploadImage(url: string, base64Data: string, filename: string): Promise<string> {
    try {
      const cleanUrl = url.replace(/\/$/, '');

      // Detect mixed content browser lock early
      if (window.location.protocol === 'https:' && (cleanUrl.includes('127.0.0.1') || cleanUrl.includes('localhost') || cleanUrl.startsWith('http://'))) {
        throw new Error(
          'Secured Origin Limit: This workspace is served over HTTPS, which prevents direct HTTP requests to your local gaming layout (Mixed Content). To run with local ComfyUI: (1) Run this app locally by cloning it and starting it with `npm run dev` (HTTP localhost has zero restrictions), or (2) select Fal.ai Cloud in settings.'
        );
      }

      // Convert base64 data to blob natively without using fetch() to bypass sandboxed CSP iframe restrictions
      let blob: Blob;
      if (base64Data.startsWith('data:')) {
        const parts = base64Data.split(';base64,');
        const contentType = parts[0].split(':')[1] || 'image/png';
        const raw = window.atob(parts[1]);
        const rawLength = raw.length;
        const uInt8Array = new Uint8Array(rawLength);
        
        for (let i = 0; i < rawLength; ++i) {
          uInt8Array[i] = raw.charCodeAt(i);
        }
        blob = new Blob([uInt8Array], { type: contentType });
      } else {
        const response = await fetch(base64Data);
        blob = await response.blob();
      }
      
      const formData = new FormData();
      formData.append('image', blob, filename);
      formData.append('overwrite', 'true');

      const uploadResponse = await fetch(`${cleanUrl}/upload/image`, {
        method: 'POST',
        body: formData,
      });

      if (!uploadResponse.ok) {
        throw new Error(`Upload failed: ${uploadResponse.statusText}`);
      }

      const resJson = await uploadResponse.json();
      return resJson.name || filename;
    } catch (err: any) {
      console.error('Error uploading image to ComfyUI:', err);
      throw new Error(`Failed to upload asset to ComfyUI: ${err.message}`);
    }
  }

  async testConnection(url: string): Promise<{ success: boolean; message: string }> {
    try {
      const cleanUrl = url.replace(/\/$/, '');
      
      // Detect mixed content early configuration failures
      if (window.location.protocol === 'https:' && (cleanUrl.includes('127.0.0.1') || cleanUrl.includes('localhost') || cleanUrl.startsWith('http://'))) {
        return {
          success: false,
          message: 'Connection Blocked (Mixed Content): This workspace app runs on a secure HTTPS protocol, which prevents browsers from fetching insecure local HTTP endpoints like 127.0.0.1 or localhost. To connect successfully: (1) Run this app locally by starting it with `npm run dev` (HTTP localhost has zero restrictions), or (2) select Fal.ai Cloud in settings.'
        };
      }

      // Test HTTP Endpoint
      const systemResponse = await fetch(`${cleanUrl}/system_info`, { mode: 'cors' });
      if (!systemResponse.ok) {
        return { 
          success: false, 
          message: `Server returned error status: ${systemResponse.status} ${systemResponse.statusText}` 
        };
      }

      // Test WebSocket (WS can be tested by opening briefly)
      const wsUrl = cleanUrl.replace(/^http/, 'ws') + '/ws?clientId=test-connection';
      return new Promise((resolve) => {
        const ws = new WebSocket(wsUrl);
        const timeout = setTimeout(() => {
          ws.close();
          resolve({ 
            success: true, 
            message: 'Connected to ComfyUI, but WebSocket connection handshaking timed out (CORS is configured correctly!).' 
          });
        }, 3000);

        ws.onopen = () => {
          clearTimeout(timeout);
          ws.close();
          resolve({ success: true, message: 'Successfully connected! ComfyUI HTTP + WebSocket channels ready.' });
        };

        ws.onerror = (err) => {
          clearTimeout(timeout);
          ws.close();
          resolve({ 
            success: true, 
            message: 'Connected via HTTP (WebSocket check skipped or bypassed by firewall/browser shields).' 
          });
        };
      });
    } catch (err: any) {
      return {
        success: false,
        message: `Connection failed. Make sure ComfyUI is running on ${url} and was launched with the --allow-cors or --enable-cors-header command-line argument. Details: ${err.message}`
      };
    }
  }

  // Generates complete, compatible ComfyUI workflows dynamically mapping standard workflows.
  private buildWorkflow(
    mode: GenerationMode,
    params: GenerationParams,
    initFileName?: string,
    maskFileName?: string
  ): any {
    const seed = params.seed || Math.floor(Math.random() * 1000000);

    if (mode === 't2i') {
      return {
        "3": {
          "inputs": {
            "seed": seed,
            "steps": params.steps,
            "cfg": params.cfg,
            "sampler_name": "euler",
            "scheduler": "normal",
            "denoise": 1,
            "model": [ "4", 0 ],
            "positive": [ "6", 0 ],
            "negative": [ "7", 0 ],
            "latent_image": [ "5", 0 ]
          },
          "class_type": "KSampler",
          "_meta": { "title": "Main KSampler" }
        },
        "4": {
          "inputs": { "ckpt_name": "flux1-dev-fp8.safetensors" },
          "class_type": "CheckpointLoaderSimple",
          "_meta": { "title": "Load Checkpoint (SDXL/Flux)" }
        },
        "5": {
          "inputs": {
            "width": params.width,
            "height": params.height,
            "batch_size": 1
          },
          "class_type": "EmptyLatentImage",
          "_meta": { "title": "Empty Latent Image" }
        },
        "6": {
          "inputs": {
            "text": params.prompt,
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "CLIP Text Encode (Positive Prompt)" }
        },
        "7": {
          "inputs": {
            "text": params.negativePrompt || "text, watermark, poor quality, bad anatomy, deformed",
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "CLIP Text Encode (Negative Prompt)" }
        },
        "8": {
          "inputs": {
            "samples": [ "3", 0 ],
            "vae": [ "4", 2 ]
          },
          "class_type": "VAEDecode",
          "_meta": { "title": "VAE Decode" }
        },
        "9": {
          "inputs": {
            "filename_prefix": "ImagineForge_T2I",
            "images": [ "8", 0 ]
          },
          "class_type": "SaveImage",
          "_meta": { "title": "Save Generator Result" }
        }
      };
    }

    if (mode === 'i2i') {
      return {
        "3": {
          "inputs": {
            "seed": seed,
            "steps": params.steps,
            "cfg": params.cfg,
            "sampler_name": "euler",
            "scheduler": "normal",
            "denoise": params.denoise,
            "model": [ "4", 0 ],
            "positive": [ "6", 0 ],
            "negative": [ "7", 0 ],
            "latent_image": [ "11", 0 ]
          },
          "class_type": "KSampler",
          "_meta": { "title": "Main KSampler (I2I)" }
        },
        "4": {
          "inputs": { "ckpt_name": "flux1-dev-fp8.safetensors" },
          "class_type": "CheckpointLoaderSimple",
          "_meta": { "title": "Checkpoint Loader" }
        },
        "6": {
          "inputs": {
            "text": params.prompt,
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "Positive Prompt" }
        },
        "7": {
          "inputs": {
            "text": params.negativePrompt || "poor quality, bad anatomy",
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "Negative Prompt" }
        },
        "10": {
          "inputs": {
            "image": initFileName || ""
          },
          "class_type": "LoadImage",
          "_meta": { "title": "Load Init Image" }
        },
        "11": {
          "inputs": {
            "pixels": [ "10", 0 ],
            "vae": [ "4", 2 ]
          },
          "class_type": "VAEEncode",
          "_meta": { "title": "VAE Encode" }
        },
        "8": {
          "inputs": {
            "samples": [ "3", 0 ],
            "vae": [ "4", 2 ]
          },
          "class_type": "VAEDecode",
          "_meta": { "title": "VAE Decode" }
        },
        "9": {
          "inputs": {
            "filename_prefix": "ImagineForge_I2I",
            "images": [ "8", 0 ]
          },
          "class_type": "SaveImage",
          "_meta": { "title": "Save Generator Result" }
        }
      };
    }

    if (mode === 'inpaint') {
      return {
        "3": {
          "inputs": {
            "seed": seed,
            "steps": params.steps,
            "cfg": params.cfg,
            "sampler_name": "euler",
            "scheduler": "normal",
            "denoise": params.denoise,
            "model": [ "4", 0 ],
            "positive": [ "6", 0 ],
            "negative": [ "7", 0 ],
            "latent_image": [ "12", 0 ]
          },
          "class_type": "KSampler",
          "_meta": { "title": "Main KSampler (Inpaint)" }
        },
        "4": {
          "inputs": { "ckpt_name": "flux1-dev-fp8.safetensors" },
          "class_type": "CheckpointLoaderSimple",
          "_meta": { "title": "Checkpoint Loader" }
        },
        "6": {
          "inputs": {
            "text": params.prompt,
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "Positive Prompt" }
        },
        "7": {
          "inputs": {
            "text": params.negativePrompt || "blurry, weird boundaries, glowing edges, bad quality",
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "Negative Prompt" }
        },
        "10": {
          "inputs": {
            "image": initFileName || ""
          },
          "class_type": "LoadImage",
          "_meta": { "title": "Load Inpaint Canvas Image" }
        },
        "11": {
          "inputs": {
            "image": maskFileName || ""
          },
          "class_type": "LoadImage",
          "_meta": { "title": "Load Mask Canvas Image" }
        },
        "12": {
          "inputs": {
            "samples": [ "13", 0 ],
            "mask": [ "11", 0 ],
            "grow_mask_by": 6
          },
          "class_type": "VAEEncodeForInpaint",
          "_meta": { "title": "VAE Encode For Inpaint" }
        },
        "13": {
          "inputs": {
            "pixels": [ "10", 0 ],
            "vae": [ "4", 2 ]
          },
          "class_type": "VAEEncode",
          "_meta": { "title": "VAE Encode Init Pixels" }
        },
        "8": {
          "inputs": {
            "samples": [ "3", 0 ],
            "vae": [ "4", 2 ]
          },
          "class_type": "VAEDecode",
          "_meta": { "title": "VAE Decode Inpainted" }
        },
        "9": {
          "inputs": {
            "filename_prefix": "ImagineForge_Inpaint",
            "images": [ "8", 0 ]
          },
          "class_type": "SaveImage",
          "_meta": { "title": "Save Inpainted Result" }
        }
      };
    }

    if (mode === 't2v' || mode === 'i2v') {
      // WAN 2.2 / CogVideoX / SVD default structure mapping
      const baseVideoNode = {
        "3": {
          "inputs": {
            "seed": seed,
            "steps": params.steps || 25,
            "cfg": params.cfg || 6.0,
            "sampler_name": "uni_pc",
            "scheduler": "normal",
            "denoise": mode === 'i2v' ? (params.denoise || 0.8) : 1.0,
            "model": [ "4", 0 ],
            "positive": [ "6", 0 ],
            "negative": [ "7", 0 ],
            "latent_image": mode === 'i2v' ? [ "11", 0 ] : [ "5", 0 ]
          },
          "class_type": "KSampler",
          "_meta": { "title": "Sampler (Video Wan/SVD)" }
        },
        "4": {
          "inputs": { "ckpt_name": "wan2.1_t2v_1.3b_fp8.safetensors" },
          "class_type": "CheckpointLoaderSimple",
          "_meta": { "title": "Load Video Model" }
        },
        "5": {
          "inputs": {
            "width": params.width || 832,
            "height": params.height || 480,
            "batch_size": params.duration || 16
          },
          "class_type": "EmptyLatentImage",
          "_meta": { "title": "Empty Latent Structure" }
        },
        "6": {
          "inputs": {
            "text": params.prompt,
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "Video Scenario CLIP" }
        },
        "7": {
          "inputs": {
            "text": params.negativePrompt || "blurry, low contrast, text watermark",
            "clip": [ "4", 1 ]
          },
          "class_type": "CLIPTextEncode",
          "_meta": { "title": "Video Negative Prompt" }
        },
        "8": {
          "inputs": {
            "samples": [ "3", 0 ],
            "vae": [ "4", 2 ]
          },
          "class_type": "VAEDecode",
          "_meta": { "title": "VAE Video Decode" }
        },
        "9": {
          "inputs": {
            "filename_prefix": "ImagineForge_Video",
            "images": [ "8", 0 ]
          },
          "class_type": "SaveImage",
          "_meta": { "title": "Save Video Frame Series" }
        }
      };

      if (mode === 'i2v' && initFileName) {
        return {
          ...baseVideoNode,
          "10": {
            "inputs": { "image": initFileName },
            "class_type": "LoadImage",
            "_meta": { "title": "Load Reference Image" }
          },
          "11": {
            "inputs": {
              "pixels": [ "10", 0 ],
              "vae": [ "4", 2 ]
            },
            "class_type": "VAEEncode",
            "_meta": { "title": "VAE Encode Image Ref" }
          }
        };
      }

      return baseVideoNode;
    }

    return {};
  }

  async generate(
    mode: GenerationMode,
    params: GenerationParams,
    config: { url: string; apiKey?: string; workflows?: Record<string, string> },
    onProgress: (p: GenerationProgress) => void
  ): Promise<MediaItem> {
    const cleanUrl = config.url.replace(/\/$/, '');
    const client_id = 'imagineforge_client_' + Math.random().toString(36).substr(2, 9);

    onProgress({ status: 'starting', percent: 5, message: 'Uploading assets and checking nodes...' });

    let initFileName: string | undefined;
    let maskFileName: string | undefined;

    // Handle Image uploads
    if (params.initImage) {
      const extension = 'png';
      initFileName = `init_${Date.now()}.${extension}`;
      initFileName = await this.uploadImage(cleanUrl, params.initImage, initFileName);
    }

    if (params.maskImage) {
      const extension = 'png';
      maskFileName = `mask_${Date.now()}.${extension}`;
      maskFileName = await this.uploadImage(cleanUrl, params.maskImage, maskFileName);
    }

    // Try parsing custom workflow if supplied in configs, fallback to generated template
    let workflowJson: any;
    const customWorkflowStr = config.workflows?.[mode];

    if (customWorkflowStr) {
      try {
        workflowJson = JSON.parse(customWorkflowStr);
        onProgress({ status: 'starting', percent: 10, message: 'Injecting dynamic values into custom workflow...' });
        
        // Dynamic search-and-replace to inject variables into custom workflows
        const replaceParams = (obj: any) => {
          for (const key in obj) {
            if (typeof obj[key] === 'object' && obj[key] !== null) {
              replaceParams(obj[key]);
            } else if (typeof obj[key] === 'string') {
              if (obj[key] === '{{PROMPT}}') obj[key] = params.prompt;
              else if (obj[key] === '{{NEGATIVE_PROMPT}}') obj[key] = params.negativePrompt || '';
              else if (obj[key] === '{{WIDTH}}' || obj[key] === '{{width}}') obj[key] = params.width;
              else if (obj[key] === '{{HEIGHT}}' || obj[key] === '{{height}}') obj[key] = params.height;
              else if (obj[key] === '{{STEPS}}' || obj[key] === '{{steps}}') obj[key] = Number(params.steps);
              else if (obj[key] === '{{CFG}}' || obj[key] === '{{cfg}}') obj[key] = Number(params.cfg);
              else if (obj[key] === '{{DENOISE}}' || obj[key] === '{{denoise}}') obj[key] = Number(params.denoise);
              else if (obj[key] === '{{SEED}}' || obj[key] === '{{seed}}') obj[key] = params.seed || Math.floor(Math.random() * 10000);
              else if (obj[key] === '{{INIT_IMAGE}}' && initFileName) obj[key] = initFileName;
              else if (obj[key] === '{{MASK_IMAGE}}' && maskFileName) obj[key] = maskFileName;
            }
          }
        };
        replaceParams(workflowJson);
      } catch (err) {
        console.error('Custom workflow parsing failed, fallback to default schema', err);
        workflowJson = this.buildWorkflow(mode, params, initFileName, maskFileName);
      }
    } else {
      workflowJson = this.buildWorkflow(mode, params, initFileName, maskFileName);
    }

    // Connect to WebSocket channel for progressive frames monitoring
    return new Promise((resolve, reject) => {
      const wsUrl = cleanUrl.replace(/^http/, 'ws') + `/ws?clientId=${client_id}`;
      const ws = new WebSocket(wsUrl);

      let promptId: string | null = null;
      let isDone = false;

      const finishAndClean = () => {
        isDone = true;
        try {
          ws.close();
        } catch (e) {}
      };

      // Set fallback long polling if WS disconnects or fails
      const startPollingFallback = (id: string) => {
        let attempts = 0;
        const maxAttempts = 150; // 5 mins max
        
        const poll = async () => {
          if (isDone) return;
          try {
            const histRes = await fetch(`${cleanUrl}/history/${id}`);
            if (histRes.ok) {
              const histData = await histRes.json();
              if (histData[id]) {
                const outputs = histData[id].outputs;
                const images: any[] = [];
                for (const nodeId in outputs) {
                  if (outputs[nodeId].images) {
                    images.push(...outputs[nodeId].images);
                  }
                  if (outputs[nodeId].gifs) {
                    images.push(...outputs[nodeId].gifs);
                  }
                }
                if (images.length > 0) {
                  finishAndClean();
                  const targetImage = images[0];
                  const viewUrl = `${cleanUrl}/view?filename=${encodeURIComponent(targetImage.filename)}&subfolder=${encodeURIComponent(targetImage.subfolder || '')}&type=${encodeURIComponent(targetImage.type || 'output')}`;
                  
                  resolve(this.createMediaItem(viewUrl, mode, params, targetImage.filename.endsWith('.mp4') || targetImage.filename.endsWith('.gif') ? 'video' : 'image'));
                  return;
                }
              }
            }
          } catch (e) {
            console.error('Error polling history:', e);
          }
          
          attempts++;
          if (attempts < maxAttempts) {
            setTimeout(poll, 2000);
          } else {
            finishAndClean();
            reject(new Error('Generation exceeded maximum latency or poll limit exceeded. Please verify ComfyUI console logs.'));
          }
        };
        setTimeout(poll, 3000);
      };

      ws.onopen = async () => {
        try {
          onProgress({ status: 'starting', percent: 12, message: 'Queueing prompt payload...' });
          
          const promptResponse = await fetch(`${cleanUrl}/prompt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: workflowJson, client_id }),
          });

          if (!promptResponse.ok) {
            const errorText = await promptResponse.text();
            throw new Error(`ComfyUI Queue Error: ${promptResponse.status} - ${errorText}`);
          }

          const promptData = await promptResponse.json();
          promptId = promptData.prompt_id;
          
          onProgress({ status: 'generating', percent: 15, message: `Acquired slot in local queue (Prompt ID: ${promptId?.slice(0,8)})...` });
          
          // Setup polling as safety measure alongside WebSocket
          if (promptId) {
            startPollingFallback(promptId);
          }
        } catch (err: any) {
          finishAndClean();
          reject(err);
        }
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'status' && message.data?.status?.exec_info) {
            const queue = message.data.status.exec_info.queue_remaining;
            if (queue > 0 && !isDone) {
              onProgress({ status: 'generating', percent: 15, message: `Waiting on Queue... ${queue} job(s) ahead.` });
            }
          }

          if (message.type === 'progress') {
            const { value, max } = message.data;
            const percentage = Math.round(15 + (value / max) * 80);
            onProgress({ 
              status: 'generating', 
              percent: percentage, 
              message: `Rendering image pixels... step ${value} of ${max}` 
            });
          }

          if (message.type === 'executed' && message.data?.prompt_id === promptId) {
            // Found final output node
            const outputs = message.data.output;
            const images = outputs.images || outputs.gifs || [];
            if (images.length > 0) {
              finishAndClean();
              const targetImage = images[0];
              const viewUrl = `${cleanUrl}/view?filename=${encodeURIComponent(targetImage.filename)}&subfolder=${encodeURIComponent(targetImage.subfolder || '')}&type=${encodeURIComponent(targetImage.type || 'output')}`;
              
              resolve(this.createMediaItem(viewUrl, mode, params, targetImage.filename.endsWith('.mp4') || targetImage.filename.endsWith('.gif') ? 'video' : 'image'));
            }
          }
        } catch (e) {
          console.error('Error handling WS message payload:', e);
        }
      };

      ws.onerror = (err) => {
        console.warn('ComfyUI adapter socket failure, switching exclusively to HTTP history polling.', err);
      };

      ws.onclose = () => {
        // Fallback takes care if WS closes pre-emptively but promptId is present
        if (!promptId && !isDone) {
          reject(new Error('WebSocket connection disconnected prematurely. Unable to dispatch rendering command.'));
        }
      };
    });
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
        seed: params.seed,
      },
      createdAt: Date.now(),
      isFavorite: false,
    };
  }

  getCapabilities() {
    return {
      supportedModes: ['t2i', 'i2i', 'inpaint', 't2v', 'i2v'] as GenerationMode[],
      hasProgressSupport: true,
    };
  }
}
