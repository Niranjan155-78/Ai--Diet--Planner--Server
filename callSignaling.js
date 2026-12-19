const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { randomUUID } = require("crypto");
const User = require("./models/User");
const ContactRequest = require("./models/ContactRequest");
const ChatMessage = require("./models/ChatMessage");

const userRoom = (userId) => `user:${userId}`;
const CALL_TIMEOUT_MS = 45_000;

function attachCallSignaling(io) {
  const calls = new Map();
  const busyUsers = new Map();

  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error("Authentication required"));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.id || !["user", "nutrenist"].includes(decoded.role)) {
        return next(new Error("Only users and nutritionists can join calls"));
      }

      socket.data.user = { id: String(decoded.id), role: decoded.role };
      next();
    } catch (error) {
      next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", (socket) => {
    const { id: userId, role } = socket.data.user;
    socket.join(userRoom(userId));

    const sendError = (message) => socket.emit("call:error", { message });
    const releaseCall = (call, event, payload = {}) => {
      clearTimeout(call.timeout);
      calls.delete(call.id);
      busyUsers.delete(call.callerId);
      busyUsers.delete(call.recipientId);

      [call.callerSocketId, call.recipientSocketId].forEach((socketId) => {
        if (!socketId) return;
        io.sockets.sockets.get(socketId)?.leave(call.id);
        io.to(socketId).emit(event, { callId: call.id, ...payload });
      });
      if (!call.recipientSocketId) {
        io.to(userRoom(call.recipientId)).emit(event, {
          callId: call.id,
          ...payload,
        });
      }
    };

    socket.on("call:request", async ({ nutritionistId, patientId } = {}) => {
      const recipientId = role === "user" ? nutritionistId : patientId;
      if (!mongoose.isValidObjectId(recipientId)) {
        return sendError(
          role === "user"
            ? "A valid nutritionist is required"
            : "A valid patient is required",
        );
      }
      if (busyUsers.has(userId)) return sendError("You are already in a call");

      try {
        const recipient = await User.findById(recipientId)
          .select("name role isProfileComplete contactPreference")
          .lean();
        if (!recipient) return sendError("The other participant was not found");

        let nutritionistId;
        let patientId;
        if (role === "user") {
          if (
            recipient.role !== "nutrenist" ||
            !recipient.isProfileComplete ||
            !Array.isArray(recipient.contactPreference) ||
            !recipient.contactPreference.includes("call")
          ) {
            return sendError("This nutritionist is not available for calls");
          }
          nutritionistId = String(recipient._id);
          patientId = userId;
        } else {
          if (recipient.role !== "user") {
            return sendError("You can only call a patient");
          }
          const [contactRequest, chatMessage] = await Promise.all([
            ContactRequest.exists({
              userId: recipient._id,
              nutritionistId: userId,
            }),
            ChatMessage.exists({
              $or: [
                { senderId: userId, recipientId: recipient._id },
                { senderId: recipient._id, recipientId: userId },
              ],
            }),
          ]);
          if (!contactRequest && !chatMessage) {
            return sendError("You can only call a patient who has contacted you");
          }
          nutritionistId = userId;
          patientId = String(recipient._id);
        }

        const targetId = String(recipient._id);
        if (busyUsers.has(targetId)) {
          return sendError("The other participant is already in a call");
        }
        if (!io.sockets.adapter.rooms.get(userRoom(targetId))?.size) {
          return sendError("The other participant is currently offline");
        }

        const caller = await User.findById(userId).select("name").lean();
        if (!caller) return sendError("Your account could not be found");

        const call = {
          id: randomUUID(),
          callerId: userId,
          callerRole: role,
          callerSocketId: socket.id,
          callerName: caller.name,
          recipientId: targetId,
          recipientRole: recipient.role,
          recipientName: recipient.name,
          nutritionistId,
          patientId,
          recipientSocketId: null,
          accepted: false,
        };
        calls.set(call.id, call);
        call.timeout = setTimeout(() => {
          if (calls.get(call.id) === call && !call.accepted) {
            releaseCall(call, "call:unanswered", {
              message: "The nutritionist did not answer",
            });
          }
        }, CALL_TIMEOUT_MS);
        call.timeout.unref();
        busyUsers.set(call.callerId, call.id);
        busyUsers.set(call.recipientId, call.id);
        socket.join(call.id);
        socket.emit("call:ringing", {
          callId: call.id,
          peerName: call.recipientName,
        });
        io.to(userRoom(call.recipientId)).emit("call:incoming", {
          callId: call.id,
          callerName: call.callerName,
          callerRole: call.callerRole,
        });
      } catch (error) {
        console.error("Create call error:", error);
        sendError("Unable to start the call");
      }
    });

    socket.on("call:accept", async ({ callId } = {}) => {
      const call = calls.get(callId);
      if (!call || call.recipientId !== userId || call.recipientRole !== role) {
        return sendError("This call is no longer available");
      }
      if (call.accepted || call.accepting) {
        return sendError("This call has already been accepted");
      }

      call.accepting = true;
      if (call.callerRole === "user") {
        try {
          await ContactRequest.findOneAndUpdate(
            { userId: call.patientId, nutritionistId: call.nutritionistId },
            {
              $set: { status: "accepted" },
              $setOnInsert: { message: "Audio/video consultation" },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true },
          );
        } catch (error) {
          call.accepting = false;
          console.error("Save accepted call contact error:", error);
          return sendError("Unable to save the patient contact");
        }
      }

      if (calls.get(call.id) !== call || !socket.connected) return;

      call.accepted = true;
      call.accepting = false;
      call.recipientSocketId = socket.id;
      socket.join(call.id);
      socket.emit("call:accepted", { callId: call.id });
      io.to(userRoom(call.recipientId))
        .except(socket.id)
        .emit("call:answered-elsewhere", { callId: call.id });
      io.to(call.callerSocketId).emit("call:accepted", { callId: call.id });
    });

    socket.on("call:decline", ({ callId } = {}) => {
      const call = calls.get(callId);
      if (!call || call.recipientId !== userId || call.recipientRole !== role) {
        return sendError("This call is no longer available");
      }
      releaseCall(call, "call:declined", {
        message: "The other participant declined the call",
      });
    });

    socket.on("call:offer", ({ callId, offer } = {}) => {
      const call = calls.get(callId);
      if (
        !call ||
        !call.accepted ||
        call.callerSocketId !== socket.id ||
        !offer ||
        offer.type !== "offer" ||
        typeof offer.sdp !== "string"
      ) {
        return sendError("Invalid call offer");
      }
      io.to(call.recipientSocketId).emit("call:offer", { callId, offer });
    });

    socket.on("call:answer", ({ callId, answer } = {}) => {
      const call = calls.get(callId);
      if (
        !call ||
        !call.accepted ||
        call.recipientSocketId !== socket.id ||
        !answer ||
        answer.type !== "answer" ||
        typeof answer.sdp !== "string"
      ) {
        return sendError("Invalid call answer");
      }
      io.to(call.callerSocketId).emit("call:answer", { callId, answer });
    });

    socket.on("call:ice", ({ callId, candidate } = {}) => {
      const call = calls.get(callId);
      if (
        !call ||
        !call.accepted ||
        !candidate ||
        typeof candidate.candidate !== "string"
      ) {
        return sendError("Invalid network candidate");
      }

      const recipientSocketId =
        call.callerSocketId === socket.id
          ? call.recipientSocketId
          : call.recipientSocketId === socket.id
            ? call.callerSocketId
            : null;
      if (!recipientSocketId) return sendError("You are not a participant in this call");
      io.to(recipientSocketId).emit("call:ice", { callId, candidate });
    });

    socket.on("call:end", ({ callId } = {}) => {
      const call = calls.get(callId);
      if (
        !call ||
        (call.callerSocketId !== socket.id && call.recipientSocketId !== socket.id)
      ) {
        return sendError("This call is no longer available");
      }
      releaseCall(call, "call:ended");
    });

    socket.on("disconnect", () => {
      for (const call of calls.values()) {
        if (call.callerSocketId === socket.id || call.recipientSocketId === socket.id) {
          releaseCall(call, "call:ended", { message: "The other participant disconnected" });
        }
      }
    });
  });
}

module.exports = attachCallSignaling;
