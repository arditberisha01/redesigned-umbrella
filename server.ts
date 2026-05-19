import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Setup generous limits for handling base64 clip frames and base LUT assets
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Setup Server-Side AI Client
const aiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (aiKey) {
  ai = new GoogleGenAI({
    apiKey: aiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
} else {
  console.warn("CRITICAL: GEMINI_API_KEY environment variable is missing. Full-grade Copy functions will fail.");
}

// API: Process and copy color grade parameters using Gemini 3.5 Flash
app.post("/api/grade", async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "Gemini AI connection is not configured on this server." });
  }

  try {
    const { inputType, inputValue, frames } = req.body;

    let basePrompt = "";
    const contentParts: any[] = [];

    if (inputType === "movie") {
      basePrompt = `Analyze the typical, highly detailed color grading, cinema style, contrast curves, and overall aesthetic temperature of the feature film: "${inputValue}". Describe its visual color signature and extract precise color grade parameters.`;
    } else if (inputType === "link") {
      basePrompt = `Analyze the color palette, contrast levels, temperature offsets, and visual aesthetic based on this video link reference URL: "${inputValue}". Predict the ideal cinema LUT replication.`;
    } else if (inputType === "video") {
      basePrompt = `You are analyzing an uploaded user video clip. Below are extracted keyframes from the clip. Analyze these visual images to extract the exact color palettes, exposures, contrast ratios, and shadow tints present in this footage, and suggest the replication curve values.`;
      
      // Add each frame as inline visual data to prompt Gemini
      if (Array.isArray(frames) && frames.length > 0) {
        for (const base64Src of frames) {
          // base64Src usually resembles "data:image/png;base64,iVBORw..."
          const match = base64Src.match(/^data:(image\/\w+);base64,(.+)$/);
          if (match) {
            const mimeType = match[1];
            const base64Data = match[2];
            contentParts.push({
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            });
          }
        }
      }
    } else {
      return res.status(400).json({ error: "Invalid copy grading input type." });
    }

    // Add prompt instructions to prioritize film look parameters
    const finalPrompt = `${basePrompt}
    Make sure to capture:
    1. Overall exposure offset.
    2. Pivot-based contrast curvature.
    3. Chromatic saturation scale.
    4. Temperature (kelvin scale orange-blue) and Tint (green-magenta).
    5. Shadows tint (particularly for shadows, like teal undertones) and highlights tint.
    6. Channels curvature gamma scales.
    7. A summary definition explaining the look.`;

    contentParts.push({ text: finalPrompt });

    const systemInstruction = `You are a world-class Hollywood cinema colorist, Senior DIT (Digital Imaging Technician), and color science color grader.
Your task is to analyze the reference source supplied and return highly detailed, mathematically precise color grading coefficients.
Your parameters will be fed into a 3D LUT generator applying standard color calculations.
Ensure the coefficients accurately recreate the requested aesthetic:
- exposure: Float indicating offset. Range: -2.0 to 2.0. Positive warms or overexposes, negative reduces highlights. Crucial: for standard looks, range between -0.5 and 0.5 is ideal.
- contrast: Float indicating pivot curve punch. Range: -0.5 to 0.5. Zero is native.
- saturation: Float indicating color saturation lift. Range: -1.0 to 1.0. Zero is neutral.
- temperature: Float indicating Kelvin shift (Orange/Blue). Range: -0.5 (cool cyan/blue) to 0.5 (warm amber/orange).
- tint: Float indicating magenta/green Tint. Range: -0.5 (green tint) to 0.5 (magenta/purple tint).
- highlightsColor: Array of exactly 3 floats [r, g, b] representing the highlights tint offset. Each between 0.0 and 1.0. (Normal neutral balance is [0.5, 0.5, 0.5]).
- shadowsColor: Array of exactly 3 floats [r, g, b] representing the shadows tint offset. Each between 0.0 and 1.0. (Neutral is [0.5, 0.5, 0.5]. Highlight/shadow split grading handles differences, e.g., Teal shadow is around [0.4, 0.52, 0.65]).
- highlightsPivot: Float threshold boundary point above which highlightsColor begins blending. Range: 0.5 to 0.9 (Default: 0.75).
- shadowsPivot: Float threshold boundary point below which shadowsColor begins blending. Range: 0.1 to 0.5 (Default: 0.25).
- gamma: Array of exactly 3 floats [red_gamma, green_gamma, blue_gamma] for RGB curve bends. Neutral is [1.0, 1.0, 1.0]. Range: 0.6 (lighter/brighter highlights) to 1.6 (deeper/darker offsets).
- vibeDescription: String summary describing the color feel. Keep it professional (e.g., 'Teal and orange cinematic split with cool highlights and heavily crushed rich dark shadow curves').

Your output must confirm exactly with this JSON representation. Do NOT add markdown ticks or preamble.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contentParts,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            exposure: { type: Type.NUMBER },
            contrast: { type: Type.NUMBER },
            saturation: { type: Type.NUMBER },
            temperature: { type: Type.NUMBER },
            tint: { type: Type.NUMBER },
            highlightsColor: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
              description: "Array of exactly 3 floats [r, g, b] centered around 0.5 representing highlight tint offset"
            },
            shadowsColor: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
              description: "Array of exactly 3 floats [r, g, b] centered around 0.5 representing shadow tint offset"
            },
            highlightsPivot: { type: Type.NUMBER },
            shadowsPivot: { type: Type.NUMBER },
            gamma: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
              description: "Array of exactly 3 floats [r_gamma, g_gamma, b_gamma] for channel luminance curvature"
            },
            vibeDescription: { type: Type.STRING }
          },
          required: [
            "exposure",
            "contrast",
            "saturation",
            "temperature",
            "tint",
            "highlightsColor",
            "shadowsColor",
            "highlightsPivot",
            "shadowsPivot",
            "gamma",
            "vibeDescription"
          ]
        }
      }
    });

    const outputText = response.text;
    if (!outputText) {
      return res.status(500).json({ error: "No response text extracted from the AI model." });
    }

    const payload = JSON.parse(outputText.trim());
    return res.json({ status: "success", data: payload });

  } catch (error: any) {
    console.error("Gemini Color Grading analysis error: ", error);
    return res.status(500).json({ error: error?.message || "An error occurred during Gemini video color science modeling." });
  }
});

// Start routing and integration
async function startServer() {
  // Vite dev middleware or production static compilation serving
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
    console.log(`Color Grade Platform Server running on http://localhost:${PORT}`);
  });
}

startServer();
