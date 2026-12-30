import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/user.js";
import { inngest } from "../inngest/client.js";

const sanitizeUser = (user) => {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  return obj;
};

export const signup = async (req, res) => {
  const { email, password, skills = [] } = req.body;

  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (password.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters long" });
  }

  try {
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: "User with this email already exists" });
    }

    const hashed = await bcrypt.hash(password, 10);
    const safeSkills = Array.isArray(skills) ? skills.filter((s) => typeof s === "string") : [];
    const user = await User.create({ email: normalizedEmail, password: hashed, skills: safeSkills });

    // Fire inngest event (don't fail signup if this fails)
    try {
      await inngest.send({
        name: "user/signup",
        data: {
          email: normalizedEmail,
        },
      });
    } catch (inngestError) {
      // Inngest errors are non-critical - signup should still succeed
      if (inngestError.message?.includes("401") || inngestError.message?.includes("Event key not found")) {
        console.warn("⚠️  Inngest dev server not running. Start it with: npm run inngest-dev");
      } else {
        console.warn("⚠️  Inngest event failed (non-critical):", inngestError.message);
      }
      // Continue with signup even if inngest fails
    }

    const token = jwt.sign(
      { _id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({ user: sanitizeUser(user), token });
  } catch (error) {
    console.error("Signup error:", error);
    // Handle duplicate email error from MongoDB
    if (error.code === 11000) {
      return res.status(400).json({ message: "User with this email already exists" });
    }
    res.status(500).json({ message: "Signup failed", details: error.message });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;

  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) return res.status(401).json({ error: "Invalid email or password" });

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign(
      { _id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({ user: sanitizeUser(user), token });
  } catch (error) {
    res.status(500).json({ error: "Login failed", details: error.message });
  }
};

export const logout = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    jwt.verify(token, process.env.JWT_SECRET, (err) => {
      if (err) return res.status(401).json({ error: "Unauthorized" });
      return res.json({ message: "Logout successfully" });
    });
  } catch (error) {
    res.status(500).json({ error: "Logout failed", details: error.message });
  }
};

export const updateUser = async (req, res) => {
  const { skills = [], role, email } = req.body;
  try {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ error: "Valid email is required" });
    }
    const allowedRoles = ["user", "moderator", "admin"];
    if (role && !allowedRoles.includes(role)) {
      return res.status(400).json({ error: "Invalid role" });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) return res.status(404).json({ error: "User not found" });

    const safeSkills = Array.isArray(skills) ? skills.filter((s) => typeof s === "string") : [];
    await User.updateOne(
      { _id: user._id },
      { skills: safeSkills.length ? safeSkills : user.skills, role: role || user.role }
    );
    return res.json({ message: "User updated successfully" });
  } catch (error) {
    res.status(500).json({ error: "Update failed", details: error.message });
  }
};

export const getUsers = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const users = await User.find().select("-password");
    return res.json(users);
  } catch (error) {
    res.status(500).json({ error: "Update failed", details: error.message });
  }
};

export const deleteUser = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const { id } = req.params;
    
    // Prevent deleting self
    if (id === req.user._id.toString()) {
      return res.status(400).json({ error: "You cannot delete yourself" });
    }

    const user = await User.findByIdAndDelete(id);
    if (!user) return res.status(404).json({ error: "User not found" });

    return res.json({ message: "User deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Delete failed", details: error.message });
  }
};

export const getProfile = async (req, res) => {
  try {
    return res.json({ user: sanitizeUser(req.user) });
  } catch (error) {
    return res.status(500).json({ error: "Failed to fetch profile", details: error.message });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { skills } = req.body;
    let parsedSkills = [];
    if (Array.isArray(skills)) {
      parsedSkills = skills.filter((s) => typeof s === "string").map((s) => s.trim()).filter(Boolean);
    } else if (typeof skills === "string") {
      parsedSkills = skills.split(",").map((s) => s.trim()).filter(Boolean);
    } else {
      return res.status(400).json({ error: "Skills must be an array or comma-separated string" });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { skills: parsedSkills },
      { new: true }
    ).select("-password");

    return res.json({ message: "Profile updated successfully", user: sanitizeUser(updatedUser) });
  } catch (error) {
    return res.status(500).json({ error: "Failed to update profile", details: error.message });
  }
};
