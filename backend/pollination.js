import express from "express";
import cors from "cors";

const app = express();

// Enable JSON and CORS for all origins
app.use(express.json());
app.use(cors());

// ✅ Pollinations route
app.get("/api/pollinations", (req, res) => {
  const prompt = req.query.prompt || "No prompt provided";
  res.json({
    message: "Pollinations API working",
    receivedPrompt: prompt,
  });
});

// ✅ Run on port 5050 (safe, not used by Docker or WSL)
const PORT = 5050;
app.listen(PORT, () => console.log(`✅ Backend running on http://localhost:${PORT}`));
