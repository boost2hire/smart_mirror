/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import ColorThief from "color-thief-browser";

interface OutfitData {
  outfit: string;
  suggestion: string;
  debugImage: string | null;
  dominantColor: string;
  colorName: string;
  lastUpdated: number;
}

/**
 * 🧠 outfitRecognition Hook (Non-blocking & Safe)
 * - Automatically analyzes webcam snapshots every few seconds
 * - Smart throttling to avoid backend overload (no 429 errors)
 * - Async design keeps voice recognition always active
 */
export function outfitRecognition(getScreenshot: () => string | null) {
  const [data, setData] = useState<OutfitData>({
    outfit: "",
    suggestion: "",
    debugImage: null,
    dominantColor: "",
    colorName: "",
    lastUpdated: 0,
  });

  useEffect(() => {
    let active = true;
    let isAnalyzing = false;
    const colorThief = new ColorThief();

    // 🧩 RGB → Color name mapping
    const rgbToName = (r: number, g: number, b: number): string => {
      const colors = [
        { name: "red", rgb: [255, 0, 0] },
        { name: "green", rgb: [0, 255, 0] },
        { name: "blue", rgb: [0, 0, 255] },
        { name: "yellow", rgb: [255, 255, 0] },
        { name: "orange", rgb: [255, 165, 0] },
        { name: "pink", rgb: [255, 105, 180] },
        { name: "purple", rgb: [128, 0, 128] },
        { name: "black", rgb: [0, 0, 0] },
        { name: "white", rgb: [255, 255, 255] },
        { name: "gray", rgb: [128, 128, 128] },
        { name: "brown", rgb: [139, 69, 19] },
        { name: "beige", rgb: [245, 245, 220] },
      ];

      let closest = "unknown";
      let minDist = Infinity;
      for (const c of colors) {
        const dist = Math.sqrt(
          Math.pow(r - c.rgb[0], 2) +
          Math.pow(g - c.rgb[1], 2) +
          Math.pow(b - c.rgb[2], 2)
        );
        if (dist < minDist) {
          minDist = dist;
          closest = c.name;
        }
      }
      return closest;
    };

    // 🚀 Main outfit analysis (safe + throttled)
    const analyzeOutfit = async () => {
      if (!active || isAnalyzing) return;
      isAnalyzing = true;

      const imageBase64 = getScreenshot?.();
      if (!imageBase64) {
        isAnalyzing = false;
        return;
      }

      try {
        const res = await fetch("http://127.0.0.1:5003/analyze_outfit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64 }),
        });

        if (res.status === 429) {
          console.log("⚠️ Skipped — backend busy, retrying later");
          isAnalyzing = false;
          return;
        }

        if (!res.ok) {
          console.warn(`⚠️ Backend returned ${res.status}`);
          isAnalyzing = false;
          return;
        }

        const dataJson = await res.json();

        // 🧩 Optional YOLO debug visualization
        const debugRes = await fetch("http://127.0.0.1:5003/debug_yolo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64 }),
        });
        const debugData = await debugRes.json();

        // 🎨 Dominant color detection
        let rgbStr = "";
        let colorName = "";
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = imageBase64;

        await new Promise<void>((resolve) => {
          img.onload = () => {
            try {
              if (!img.width || !img.height) throw new Error("Invalid image");
              const rgb = colorThief.getColor(img);
              if (Array.isArray(rgb) && rgb.length === 3) {
                const [r, g, b] = rgb;
                rgbStr = `rgb(${r},${g},${b})`;
                colorName = rgbToName(r, g, b);
              }
            } catch (err) {
              console.warn("⚠️ ColorThief failed gracefully:", err);
            }
            resolve();
          };
          img.onerror = () => {
            console.warn("⚠️ Image failed to load for color extraction");
            resolve();
          };
        });

        // ✅ Update result
        if (dataJson.detected_style && active) {
          setData({
            outfit: String(dataJson.detected_style || ""),
            suggestion: String(dataJson.suggestion || ""),
            debugImage: debugData.debug_image || null,
            dominantColor: rgbStr,
            colorName,
            lastUpdated: Date.now(),
          });

          console.log(
            `👕 Outfit analyzed: ${dataJson.detected_style} (${colorName || "unknown color"})`
          );
        } else if (dataJson.error) {
          console.warn("⚠️ Outfit analysis error:", dataJson.error);
        }
      } catch (err) {
        console.error("❌ Outfit recognition error:", err);
      } finally {
        isAnalyzing = false;
      }
    };

    // 🟢 Run immediately and every 10 seconds
    analyzeOutfit();
    const interval = setInterval(analyzeOutfit, 10000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [getScreenshot]);

  return data;
}
