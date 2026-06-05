# ImagineForge (Hope Theory) Engineering Specification

## Project Scope
ImagineForge by Hope Theory — uncensored AI generative desktop app with T2I, I2I + true inpainting (mask), T2V, I2V. Users bring their own providers (ComfyUI primary for zero censorship). Grok Imagine magic UX + full pro studios. Local-first on gaming laptop hardware.

---

## 1. Provider Abstraction Layer
- `provider-interface.ts` — clean TypeScript interface (`generate()`, `testConnection()`, `supportedModes: string[]`, `getCapabilities()`, etc.)
- `comfyui-adapter.ts` — PRIMARY uncensored backend. Full client using ComfyUI API: POST `/prompt` (workflow JSON + client_id), WebSocket `/ws?clientId=` for real-time progress, `/history/{prompt_id}` polling fallback, `/view` for image fetch. Support T2I/I2I/Inpaint (mask as base64), T2V/I2V via configurable workflows.
- `fal-adapter.ts` + `replicate-adapter.ts` — lightweight cloud skeletons.
- `custom-http-adapter.ts` — generic OpenAI-compatible endpoints.
- `index.ts` — registry switcher.

## 2. Settings & ComfyUI First-Class Support
- Configurable URL default `http://127.0.0.1:8188`, auto-detect, Test Connection with WS state handshaking.
- Provider cards, add/edit, default selection, status displays.

## 3. InpaintStudio Component
- Base image selector (gallery/history load).
- High-fidelity canvas for mask creation: brush/erase modes, size sliders. Exports mask as clean high-contrast base64.
- Inpainting parameter configurations: denoise, steps, negative prompt.
- Instant variations support.

## 4. Main UI & Polish Updates
- Inpaint tab on navigation.
- ImageStudio custom centered CTA (Grok-style large prompt box), variations triggers.
- Cybernetic dark theme: `#0a0a0f` deep black bg, `#00f0ff` electric cyan accents.

---
*Created per Hope Theory Specification instructions.*
"Never give up on your hopes."
