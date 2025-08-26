import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import validator from "validator";
import Message from "./models/Message.js";

const app = express();

/* ---------- Middleware ---------- */
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/* ---------- CORS allowlist from .env ---------- */
const allowed = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);              // same-origin/curl
    if (allowed.includes(origin)) return cb(null, true);
    return cb(new Error("Not allowed by CORS"));
  }
}));

/* ---------- Basic API rate limiting ---------- */
app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false
}));

/* ---------- MongoDB connect ---------- */
mongoose.set("strictQuery", true);
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ MongoDB connected");
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  }
})();

/* ---------- Routes ---------- */
app.get("/", (_req, res) => res.send("API is up"));

app.get("/health", (_req, res) => {
  const state = mongoose.connection.readyState; // 0,1,2,3
  res.json({ ok: state === 1, mongoState: state });
});

app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, subject, message, _gotcha } = req.body || {};

    // simple honeypot
    if (_gotcha) return res.status(200).json({ ok: true });

    // validate
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ ok: false, error: "Missing required fields" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ ok: false, error: "Invalid email" });
    }

    // save to Mongo
    const doc = await Message.create({ name, email, subject, message, ip: req.ip });
    return res.status(201).json({ ok: true, id: doc._id });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "Server error" });
  }
});

/* ---------- Start ---------- */
const port = process.env.PORT || 8080;
app.listen(port, () => console.log(`✅ API listening on http://localhost:${port}`));
