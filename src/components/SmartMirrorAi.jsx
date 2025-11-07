import React, { useState, useEffect } from "react";

// === Query GPT Backend ===
const queryAI = async (prompt, mode) => {
  const modePrompts = {
    outfit: "You are a fashion assistant. Suggest an outfit for the user:",
    interview: "You are an interview coach. Ask questions and give feedback:",
    gym: "You are a fitness coach. Create a diet and exercise plan:",
  };

  const fullPrompt = `${modePrompts[mode]}\nUser: ${prompt}`;

  try {
    const res = await fetch(
      `http://localhost:5000/api/gpt?prompt=${encodeURIComponent(fullPrompt)}`
    );
    const data = await res.json();
    return data.response || data.text || data.message || "No response received.";
  } catch (err) {
    console.error("AI fetch error:", err);
    return "⚠️ Failed to connect to the AI backend.";
  }
};

// === Text-to-Speech ===
const speak = (text) => {
  if (!text) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.lang = "en-US";
  speechSynthesis.speak(utterance);
};

export default function SmartMirrorAI() {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("outfit");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  let recognition;

  // === Voice Recognition ===
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn("Speech recognition not supported in this browser.");
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const voiceText = event.results[0][0].transcript;
      console.log("🎙️ Voice Input:", voiceText);
      setInput(voiceText);
      handleVoiceCommand(voiceText);
    };

    recognition.onend = () => setListening(false);
  }, []);

  const startListening = () => {
    if (recognition) {
      recognition.start();
      setListening(true);
      console.log("🎤 Listening...");
    }
  };

  const handleVoiceCommand = async (command) => {
    setLoading(true);
    setResponse("🤖 Thinking...");

    // Auto mode detection
    if (command.toLowerCase().includes("outfit")) setMode("outfit");
    else if (command.toLowerCase().includes("interview")) setMode("interview");
    else if (command.toLowerCase().includes("gym")) setMode("gym");

    if (command.toLowerCase().includes("detect") && mode === "outfit") {
      await detectOutfit();
      return;
    }

    const aiResponse = await queryAI(command, mode);
    setResponse(aiResponse);
    speak(aiResponse);
    setLoading(false);
  };

  // === Outfit Detection ===
  const detectOutfit = async () => {
    try {
      const video = document.getElementById("mirrorVideo");
      if (!video) {
        alert("Camera not found. Please enable webcam.");
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/jpeg");

      setLoading(true);
      setResponse("👕 Analyzing outfit...");

      const res = await fetch("http://localhost:5000/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      });

      const data = await res.json();
      const outfitSuggestion = `You are wearing ${data.outfit}. ${data.suggestion}`;
      setResponse(outfitSuggestion);
      speak(outfitSuggestion);
    } catch (err) {
      console.error(err);
      setResponse("⚠️ Error analyzing outfit. Check backend connection.");
    } finally {
      setLoading(false);
    }
  };

  // === Manual Input ===
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    setLoading(true);
    setResponse("🤖 Thinking...");
    const aiResponse = await queryAI(input, mode);
    setResponse(aiResponse);
    speak(aiResponse);
    setLoading(false);
    setInput("");
  };

  return (
    <div className="p-4 flex flex-col gap-4 max-w-md mx-auto bg-white/10 rounded-2xl shadow-lg backdrop-blur-lg border border-white/20 text-white">
      <h2 className="text-2xl font-bold text-center">✨ Smart Mirror AI</h2>

      {/* Mode Selection */}
      <div className="flex gap-2 justify-center">
        {["outfit", "interview", "gym"].map((m) => (
          <button
            key={m}
            className={`px-4 py-2 rounded-lg font-medium ${
              mode === m
                ? "bg-blue-600 text-white shadow-md"
                : "bg-gray-300 text-black"
            }`}
            onClick={() => setMode(m)}
            disabled={loading}
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type or speak your command..."
          className="flex-1 px-3 py-2 rounded-lg border border-gray-400 focus:ring-2 focus:ring-blue-500 text-black"
          disabled={loading}
        />
        <button
          type="submit"
          className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-white font-semibold"
          disabled={loading}
        >
          Send
        </button>
      </form>

      {/* Voice Button */}
      <button
        onClick={startListening}
        className={`px-4 py-2 rounded-lg ${
          listening ? "bg-red-600" : "bg-purple-600 hover:bg-purple-700"
        } text-white font-semibold`}
      >
        {listening ? "🎙️ Listening..." : "🎤 Speak"}
      </button>

      {/* Outfit Detection */}
      {mode === "outfit" && (
        <button
          onClick={detectOutfit}
          className="px-4 py-2 bg-pink-600 hover:bg-pink-700 rounded-lg text-white font-semibold"
        >
          📸 Detect Outfit
        </button>
      )}

      {/* AI Response */}
      <div className="p-4 bg-gray-800/60 rounded-lg min-h-[100px] whitespace-pre-wrap">
        {response || "💬 AI responses will appear here..."}
      </div>
    </div>
  );
}
