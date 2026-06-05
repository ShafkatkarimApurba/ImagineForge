# ImagineForge by Hope Theory 🌌

ImagineForge is an uncensored, offline-first AI generative desktop application and laboratory featuring Text-to-Image (T2I), Image-to-Image (I2I), Custom Mask Inpainting, Text-to-Video (T2V), and Image-to-Video (I2V) studios. 

Designed for local performance on modern gaming laptops (recommended 16GB+ RAM / VRAM setups), it elevates local ComfyUI into a first-class, supercharged studio suite with real-time progressive WebSocket feedback, elegant canvas masks painting, and cloud fallbacks (Fal, Replicate).

---

## ⚡ Prime Visual & Architecture Core
* **Deep Cybernetic Palette**: The interface is custom-styled with a rich slate black (`#0a0a0f`) canvas, layered glassmorphism components, and glowing electric cyan (`#00f0ff`) interactive accents.
* **Progressive WebSocket Feedback**: Real-time percentage progress bars and rendering log streams directly parsed from ComfyUI instances over active socket channels.
* **Integrated Inpaint Studio**: Dual-layered custom canvas rendering structures providing draw/erase masks with custom pixel sizes, exporting directly to white-masked base64 in ComfyUI standard format.
* **Grok-Style Prompt Center**: Centerpiece prompt workspace built with CMD+Enter trigger hotkeys and instant mutation features.

---

## 🛠️ Local ComfyUI Setup GUIDE
For complete censorship-free generations, you must run ComfyUI locally.

### 1. Simple installation (via Pinokio)
1. Download and open [Pinokio](https://pinokio.computer/).
2. Search for "ComfyUI" and click **Download / Install**.
3. Once compiled, launch ComfyUI inside Pinokio.

### 2. Manual installation (Official repository)
1. Clone the repository:
   ```bash
   git clone https://github.com/comfyanonymous/ComfyUI.git
   cd ComfyUI
   ```
2. Configure your Python dependencies and install models (e.g. `flux1-dev-fp8.safetensors` or standard SDXL checkpoints inside `models/checkpoints/` and `models/vae/`).
3. **CRITICAL**: Launch ComfyUI with CORS enabled so the browser can dispatch prompts and load masks:
   ```bash
   python main.py --allow-cors
   # or
   python main.py --enable-cors-header
   ```
4. Verify by navigating to `http://127.0.0.1:8188` on your web browser.

---

## 🚀 Running ImagineForge
```bash
# 1. Install local dependencies
npm install

# 2. Run in active local development mode
npm run dev

# 3. Create production web/desktop container builds
npm run build
```

---

> "Never give up on your hopes." — **Hope Theory**
