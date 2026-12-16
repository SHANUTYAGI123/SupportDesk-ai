import { inngest } from "../client.js";
import Ticket from "../../models/ticket.js";
import User from "../../models/user.js";
import { NonRetriableError } from "inngest";
import { sendTicketCreatedToUser, sendTicketAssignedToModerator, sendTicketAssignedToUser } from "../../utils/mailer.js";
import analyzeTicket from "../../utils/ai.js";

export const onTicketCreated = inngest.createFunction(
  { id: "on-ticket-created", retries: 2, triggers: [{ event: "ticket/created" }] },
  async ({ event, step }) => {
    try {
      const { ticketId } = event.data;
      console.log(`[Inngest] 🎫 Ticket Created event received for Ticket ID: ${ticketId}`);

      //fetch ticket from DB
      const ticket = await step.run("fetch-ticket", async () => {
        const ticketObject = await Ticket.findById(ticketId);
        if (!ticketObject) {
          console.error(`[Inngest] ❌ Ticket not found in DB for ID: ${ticketId}`);
          throw new NonRetriableError("Ticket not found");
        }
        console.log(`[Inngest] 📖 Fetched ticket: "${ticketObject.title}"`);
        return ticketObject;
      });

      // Send confirmation email to the ticket creator
      await step.run("send-confirmation-to-user", async () => {
        const creator = await User.findById(ticket.createdBy);
        if (creator) {
          console.log(`[Inngest] 📧 Sending ticket confirmation email to ${creator.email}...`);
          await sendTicketCreatedToUser(creator.email, ticket);
        }
      });
      

      await step.run("update-ticket-status", async () => {
        await Ticket.findByIdAndUpdate(ticket._id, { status: "TODO" });
        console.log(`[Inngest] 🔄 Status updated to TODO`);
      });

      const aiResponse = await step.run("call-gemini", async () => {
        const response = await analyzeTicket(ticket);
        if (!response) {
          console.log("⚠️ AI did not return valid JSON. Falling back to defaults.");
          return {
            priority: "medium",
            helpfulNotes: "AI processing failed.",
            relatedSkills: []
          };
        }
        console.log(`[Inngest] 🤖 AI Analysis complete. Suggested Skills:`, response.relatedSkills);
        return response;
      });


      const relatedskills = await step.run("ai-processing", async () => {
        let skills = [];
        if (aiResponse) {
          await Ticket.findByIdAndUpdate(ticket._id, {
            priority: !["low", "medium", "high"].includes(aiResponse.priority)
              ? "medium"
              : aiResponse.priority,
            helpfulNotes: aiResponse.helpfulNotes,
            status: "IN_PROGRESS",
            relatedSkills: aiResponse.relatedSkills,
          });
          skills = aiResponse.relatedSkills || [];
          console.log(`[Inngest] 💾 Saved AI analysis to DB.`);
        }
        return skills;
      });

      const moderator = await step.run("assign-moderator", async () => {
        const moderators = await User.find({ role: "moderator" });
        console.log(`[Inngest] 🔍 Searching for moderator among ${moderators.length} available moderators.`);
        console.log(`[Inngest] 🔍 Target skills to match against:`, relatedskills);
        
        let matched = [];
        if (relatedskills && relatedskills.length > 0) {
          const aiLowerSkills = relatedskills.map((s) => s.toLowerCase());
          for (const mod of moderators) {
            let matchCount = 0;
            for (const userSkill of mod.skills) {
              const userLower = userSkill.toLowerCase();
              if (aiLowerSkills.some((ai) => ai.includes(userLower) || userLower.includes(ai))) {
                matchCount++;
              }
            }
            if (matchCount > 0) {
              matched.push({ mod, matchCount });
            }
          }
        } else {
          // Keyword fallback when AI analysis is unavailable or returns no skills
          const ticketText = `${ticket.title} ${ticket.description}`.toLowerCase();
          for (const mod of moderators) {
            const matchCount = mod.skills.filter((s) =>
              ticketText.includes(s.toLowerCase())
            ).length;
            if (matchCount > 0) {
              matched.push({ mod, matchCount });
            }
          }
        }

        let user = null;
        if (matched.length === 1) {
          user = matched[0].mod;
        } else if (matched.length > 1) {
          const matchedIds = matched.map((m) => m.mod._id);
          const loadCounts = await Ticket.aggregate([
            { $match: { assignedTo: { $in: matchedIds }, status: { $ne: "RESOLVED" } } },
            { $group: { _id: "$assignedTo", count: { $sum: 1 } } },
          ]);
          const loadMap = new Map(loadCounts.map((c) => [c._id.toString(), c.count]));

          let best = matched[0];
          let bestLoad = loadMap.get(best.mod._id.toString()) ?? 0;
          for (let i = 1; i < matched.length; i++) {
            const candidate = matched[i];
            const load = loadMap.get(candidate.mod._id.toString()) ?? 0;
            if (load < bestLoad || (load === bestLoad && candidate.matchCount > best.matchCount)) {
              best = candidate;
              bestLoad = load;
            }
          }
          user = best.mod;
          console.log(`[Inngest] ⚖️ Least-loaded moderator selected: ${user.email} (active tickets: ${bestLoad})`);
        }

        if (!user) {
          console.log(`[Inngest] ⚠️ No matching moderator found. Falling back to Admin.`);
          user = await User.findOne({
            role: "admin",
          });
        }
        
        await Ticket.findByIdAndUpdate(ticket._id, {
          assignedTo: user?._id || null,
        });
        console.log(`[Inngest] 📌 Ticket assigned to: ${user ? user.email : "None"}`);
        
        return user ? { _id: user._id.toString(), email: user.email } : null;
      });

      // Send email to moderator AND to the ticket creator about the assignment
      await step.run("send-assignment-emails", async () => {
        if (moderator) {
          const finalTicket = await Ticket.findById(ticket._id);
          
          // Email the moderator
          console.log(`[Inngest] 📧 Sending assignment email to moderator ${moderator.email}...`);
          await sendTicketAssignedToModerator(moderator.email, finalTicket);
          
          // Email the ticket creator about the assignment
          const creator = await User.findById(ticket.createdBy);
          if (creator) {
            console.log(`[Inngest] 📧 Sending assignment notification to user ${creator.email}...`);
            await sendTicketAssignedToUser(creator.email, finalTicket, moderator.email);
          }
        }
      });

      console.log(`[Inngest] 🎉 Workflow completed successfully for Ticket: ${ticketId}`);
      return { success: true };
    } catch (err) {
      console.error("❌ [Inngest] Error running the step", err.message);
      return { success: false };
    }
  }
);
