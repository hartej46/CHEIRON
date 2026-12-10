import { Server, Socket } from "socket.io";
import {
    createGameRoom,
    clearRoomTimeouts,
    resetRoomForRematch,
    startNextRound,
    startRoomWarmup,
    submitCoordinates,
    activeRooms,
    socketToRoom,
} from "./gameState.ts";
import { verifySocketToken } from "../../middleware/socketauth.middleware.ts";

const waitingQueue: string[] = [];

export default function registerGameSockets(io_server: Server) {

    io_server.use(verifySocketToken);

    io_server.on("connection", (socket) => {
        const removeFromWaitingQueue = () => {
            const queueIndex = waitingQueue.indexOf(socket.id);
            if (queueIndex !== -1) {
                waitingQueue.splice(queueIndex, 1);
            }
        };

        const cleanupRoom = (notifyOpponent: boolean) => {
            const roomId = socketToRoom.get(socket.id);
            if (!roomId) {
                removeFromWaitingQueue();
                return;
            }

            const room = activeRooms.get(roomId);
            const opponentId = room
                ? room.player_1.id === socket.id
                    ? room.player_2.id
                    : room.player_1.id
                : undefined;
            const opponentSocket = opponentId
                ? io_server.sockets.sockets.get(opponentId)
                : undefined;

            if (room) {
                clearRoomTimeouts(room);
                room.rematchRequests.delete(socket.id);
                room.rematchRequests.clear();
            }

            activeRooms.delete(roomId);
            socketToRoom.delete(socket.id);
            if (opponentId) {
                socketToRoom.delete(opponentId);
            }

            socket.leave(roomId);
            if (opponentSocket) {
                opponentSocket.leave(roomId);
                if (notifyOpponent) {
                    opponentSocket.emit("opponent_disconnected");
                }
            }
        };

        const getAuthorizedRoom = (rawRoomId: unknown) => {
            const roomId =
                typeof rawRoomId === "string"
                    ? rawRoomId
                    : socketToRoom.get(socket.id);
            if (!roomId || socketToRoom.get(socket.id) !== roomId) {
                return null;
            }
            const room = activeRooms.get(roomId);
            if (
                !room ||
                (room.player_1.id !== socket.id && room.player_2.id !== socket.id)
            ) {
                return null;
            }
            return room;
        };

        console.log(`Player connected: socketId=${socket.id}, nickname=${socket.data.nickname}`);

        socket.on("find_match", () => {
            console.log(`[MATCHMAKING] 'find_match' received from ${socket.id} (${socket.data.nickname})`);
            const existingRoomId = socketToRoom.get(socket.id);
            if (existingRoomId && activeRooms.get(existingRoomId)?.status === "finished") {
                cleanupRoom(true);
            }

            if (waitingQueue.includes(socket.id) || socketToRoom.has(socket.id)) {
                console.log(`[MATCHMAKING] Socket ${socket.id} already in queue or room`);
                return;
            }

            // Filter out any stale, disconnected, or busy sockets from the queue
            const availableQueue = waitingQueue.filter((id) => {
                const s = io_server.sockets.sockets.get(id);
                return s?.connected && !socketToRoom.has(id) && id !== socket.id;
            });

            // Random matchmaking: pick a random opponent from the available queue
            let opponentId: string | undefined;
            let opponentSocket: Socket | undefined;

            if (availableQueue.length > 0) {
                const randomIndex = Math.floor(Math.random() * availableQueue.length);
                opponentId = availableQueue[randomIndex];
                opponentSocket = io_server.sockets.sockets.get(opponentId);

                // Remove the chosen opponent from waitingQueue
                const qIdx = waitingQueue.indexOf(opponentId);
                if (qIdx !== -1) waitingQueue.splice(qIdx, 1);
            }

            if (opponentSocket && opponentId) {
                const roomId = `room_${Date.now()}`;
                console.log(`[MATCHMAKING] Match created! Room: ${roomId} between ${socket.id} and ${opponentId}`);

                socket.join(roomId);
                opponentSocket.join(roomId);
                createGameRoom(roomId, opponentId, socket.id);

                opponentSocket.emit("match_found", {
                    roomId,
                    initiator: true,
                    opponentNickname: socket.data.nickname,
                });
                socket.emit("match_found", {
                    roomId,
                    initiator: false,
                    opponentNickname: opponentSocket?.data.nickname,
                });
            } else {
                waitingQueue.push(socket.id);
                console.log(`[MATCHMAKING] Socket ${socket.id} added to waitingQueue. Queue length: ${waitingQueue.length}`);
                socket.emit("waiting_for_opponent");
            }
        });

        socket.on("disconnect", () => {
            cleanupRoom(true);
        });

        socket.on("leave_room", () => {
            cleanupRoom(true);
        });

        // WebRTC signaling events
        socket.on("webrtc_offer", ({ roomId, sdp }) => {
            if (
                typeof roomId !== "string" ||
                socketToRoom.get(socket.id) !== roomId ||
                !activeRooms.has(roomId)
            ) {
                return;
            }
            socket.to(roomId).emit("webrtc_offer", { roomId, sdp });
        });

        socket.on("webrtc_answer", ({ roomId, sdp }) => {
            if (
                typeof roomId !== "string" ||
                socketToRoom.get(socket.id) !== roomId ||
                !activeRooms.has(roomId)
            ) {
                return;
            }
            socket.to(roomId).emit("webrtc_answer", { roomId, sdp });
        });

        socket.on("webrtc_ice_candidate", ({ roomId, candidate }) => {
            if (
                typeof roomId !== "string" ||
                socketToRoom.get(socket.id) !== roomId ||
                !activeRooms.has(roomId)
            ) {
                return;
            }
            socket.to(roomId).emit("webrtc_ice_candidate", { roomId, candidate });
        });

        const handleCoordinateSubmission = ({
            roomId,
            coordinates,
            round,
        }: {
            roomId: string;
            coordinates: number[][];
            round?: number;
        }) => {
            void submitCoordinates(roomId, socket.id, coordinates, io_server, round);
        };

        socket.on("submit_coordinates", handleCoordinateSubmission);
        socket.on("submitCoordinates", handleCoordinateSubmission);
        socket.on("client_ready", (payload: string | { roomId: string }) => {
            const roomId = typeof payload === "string" ? payload : payload.roomId;
            const room = activeRooms.get(roomId);

            if (!room) return;

            if (room.player_1.id === socket.id) {
                room.player_1.isReady = true;
            }

            if (room.player_2.id === socket.id) {
                room.player_2.isReady = true;
            }

            if (room.status === "waiting" && room.player_1.isReady && room.player_2.isReady) {
                startRoomWarmup(roomId, io_server);
            }
        });

        socket.on("rematch-request", (payload?: { roomId?: string }) => {
            const room = getAuthorizedRoom(payload?.roomId);
            if (!room) return;

            if (room.rematchRequests.has(socket.id)) {
                return;
            }

            room.rematchRequests.add(socket.id);

            const bothPlayersRequested =
                room.rematchRequests.has(room.player_1.id) &&
                room.rematchRequests.has(room.player_2.id);

            if (bothPlayersRequested) {
                resetRoomForRematch(room);
                io_server.to(room.roomId).emit("rematch-start");
                startRoomWarmup(room.roomId, io_server);
                return;
            }

            socket.to(room.roomId).emit("rematch-requested", {
                roomId: room.roomId,
            });
        });

        socket.on("rematch-decline", (payload?: { roomId?: string }) => {
            const room = getAuthorizedRoom(payload?.roomId);
            if (!room) return;

            room.rematchRequests.clear();
            socket.to(room.roomId).emit("rematch-declined", {
                roomId: room.roomId,
            });
        });

    });
}
