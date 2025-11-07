import React, { useState } from "react";

const BACKEND_URL = "http://127.0.0.1:5003";

const OutfitSuggestion = ({ imageBase64 }) => {
  const [loading, setLoading] = useState(false);
  const [style, setStyle] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState(null);

  const analyzeOutfit = async () => {
    if (!imageBase64) {
      setError("No image to analyze.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${BACKEND_URL}/analyze_outfit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64 }),
      });

      const data = await res.json();

      if (data.error) {
        setError(data.error);
      } else {
        setStyle(data.detected_style);
        setSuggestion(data.suggestion);
      }
    } catch (err) {
      setError("Connection error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-black/40 backdrop-blur-md border border-white/10 rounded-2xl p-4 mt-4 text-white shadow-lg">
      <h3 className="text-lg font-semibold mb-2">👕 Outfit Suggestion</h3>

      <button
        onClick={analyzeOutfit}
        className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg mb-3"
        disabled={loading}
      >
        {loading ? "Analyzing..." : "Analyze My Outfit"}
      </button>

      {error && <p className="text-red-400">{error}</p>}
      {style && (
        <div>
          <p className="text-gray-300">Detected Style: <b>{style}</b></p>
          <p className="text-green-400 mt-2">{suggestion}</p>
        </div>
      )}
    </div>
  );
};

export default OutfitSuggestion;
