import express from "express";
import { authenticate } from "../middlewares/auth.js";
import { createTicket, deleteTicket, getTicket, getTickets, resolveTicket, updateTicket } from "../controllers/ticket.js";

const router = express.Router();

router.get("/", authenticate, getTickets);
router.get("/:id", authenticate, getTicket);
router.post("/", authenticate, createTicket);
router.put("/:id", authenticate, updateTicket);
router.delete("/:id", authenticate, deleteTicket);
router.put("/:id/resolve", authenticate, resolveTicket);

export default router;
