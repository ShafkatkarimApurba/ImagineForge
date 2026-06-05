import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // POST /api/magic-prompt
  app.post("/api/magic-prompt", async (req, res) => {
    try {
      const { prompt } = req.body;
      if (!prompt || typeof prompt !== "string") {
        return res.status(400).json({ error: "Prompt is required" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        // Fallback enhancement if API key is not supplied
        console.warn("GEMINI_API_KEY environment variable is missing. Applying simple rule-based fallback expansion.");
        const enhanced = `${prompt}, cinematic masterpiece, dramatic lighting, high resolution rendering, intricate details, photorealistic quality, 8k resolution`;
        return res.json({ expandedPrompt: enhanced });
      }

      // Lazy load SDK to prevent issues if key is empty initially
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction:
            "You are an expert AI prompt engineer. Your goal is to expand the user's short image prompt into a highly detailed, descriptive, and cinematic image generation prompt. Add sensory details, camera parameters (e.g. 85mm lens, f/1.4), light setup, environment, atmosphere, and stylistic descriptors. Keep it extremely creative but coherent. Do NOT return any preamble, quotes, markdown formatting, explanations, or backticks. Return the prompt text and ONLY the prompt text.",
          temperature: 0.7,
        },
      });

      const expandedPrompt = response.text ? response.text.trim() : prompt;
      res.json({ expandedPrompt });
    } catch (error: any) {
      console.error("Magic Prompt generation failed:", error);
      res.status(500).json({ error: error.message || "Failed to generate Magic Prompt." });
    }
  });

  // POST /api/proxy - Generic proxy to bypass client CORS blocks
  app.post("/api/proxy", async (req, res) => {
    try {
      const { url, method = "POST", headers = {}, body } = req.body;
      if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "Target URL is required for proxying." });
      }

      console.log(`[Proxy Link] forwarding ${method} request to ${url}...`);

      // Copy and sanitize headers to avoid proxy boundary conflicts
      const cleanHeaders: Record<string, string> = {};
      for (const [key, value] of Object.entries(headers)) {
        const lowerKey = key.toLowerCase();
        if (
          lowerKey !== "host" &&
          lowerKey !== "origin" &&
          lowerKey !== "referer" &&
          lowerKey !== "content-length" &&
          lowerKey !== "connection"
        ) {
          cleanHeaders[key] = String(value);
        }
      }

      const fetchOptions: RequestInit = {
        method,
        headers: cleanHeaders,
      };

      if (method !== "GET" && method !== "HEAD" && body) {
        fetchOptions.body = typeof body === "string" ? body : JSON.stringify(body);
      }

      const apiResponse = await fetch(url, fetchOptions);
      const statusCode = apiResponse.status;
      const contentType = apiResponse.headers.get("content-type") || "";

      res.status(statusCode);
      if (contentType) {
        res.setHeader("Content-Type", contentType);
      }

      // Stream of response or buffer vs JSON
      if (contentType.includes("application/json")) {
        const json = await apiResponse.json();
        return res.json(json);
      } else if (
        contentType.includes("image/") ||
        contentType.includes("video/") ||
        contentType.includes("octet-stream") ||
        contentType.includes("application/pdf")
      ) {
        const arrayBuffer = await apiResponse.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        return res.send(buffer);
      } else {
        const text = await apiResponse.text();
        return res.send(text);
      }
    } catch (err: any) {
      console.error("[Proxy Link] error dispatching proxied request:", err);
      res.status(500).json({ error: `Proxy connector failed: ${err.message}` });
    }
  });

  // Serve static files / Vite Dev Middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start full-stack server:", err);
});
