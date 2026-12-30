import express from "express";
import {
  getUsers,
  login,
  signup,
  updateUser,
  logout,
  deleteUser,
  getProfile,
  updateProfile,
} from "../controllers/user.js";

import rateLimit from "express-rate-limit";
import { authenticate } from "../middlewares/auth.js";
const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts, please try again later." },
});

router.get("/profile", authenticate, getProfile);
router.put("/profile", authenticate, updateProfile);

router.post("/update-user", authenticate, updateUser);
router.get("/users", authenticate, getUsers);
router.delete("/users/:id", authenticate, deleteUser);

router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
router.post("/logout", logout);

export default router;
