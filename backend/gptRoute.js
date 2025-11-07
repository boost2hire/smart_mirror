// backend/gptRoute.js
import express from "express";
import axios from "axios";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const prompt = req.query.prompt;
    if (!prompt) return res.status(400).json({ error: "Missing prompt" });

    const response = await axios.get(
      "https://free-unoficial-gpt4o-mini-api-g70n.onrender.com/",
      { params: { prompt } }
    );

    res.json(response.data);
  } catch (err) {
    console.error("GPT API error:", err.message);
    res.status(500).json({ error: "Failed to fetch GPT API" });
  }
});

export default router;
