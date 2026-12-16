import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import userRoutes from "./routes/user.js";
import ticketRoutes from "./routes/ticket.js";
import inngestRouter from "./inngest/index.js";

const PORT = process.env.PORT || 3000;
const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({
  origin: [
    "http://localhost:5173",
    "https://supportdesk-ai-frontend.onrender.com",
    process.env.FRONTEND_URL,
  ].filter(Boolean),
  credentials: true
}));
app.use(express.json({ limit: "16kb" }));
app.get("/health", (_req, res) => res.status(200).json({ status: "ok" }));
app.use(inngestRouter); // Inngest endpoint (excluded from rate limiter)

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});

app.use("/api/auth", apiLimiter, userRoutes);
app.use("/api/tickets", apiLimiter, ticketRoutes);

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected ✅");
    app.listen(PORT, () => console.log("🚀 Server at http://localhost:3000"));
  })
  .catch((err) => console.error("❌ MongoDB error: ", err));
