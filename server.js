import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.static("public"));

const players = new Map();

wss.on("connection", socket => {
  const id = crypto.randomUUID();
  const player = { id, x: 0, y: 7, z: 0, yaw: 0, name: `Joueur-${id.slice(0, 4)}` };
  players.set(id, player);
  socket.send(JSON.stringify({ type: "welcome", id, players: [...players.values()] }));
  broadcast({ type: "join", player }, socket);

  socket.on("message", raw => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "move") {
        Object.assign(player, {
          x: msg.x,
          y: msg.y,
          z: msg.z,
          yaw: msg.yaw
        });
        broadcast({ type: "move", player }, socket);
      }
      if (msg.type === "chat") {
        broadcast({ type: "chat", name: player.name, text: String(msg.text).slice(0, 200) });
      }
    } catch {}
  });

  socket.on("close", () => {
    players.delete(id);
    broadcast({ type: "leave", id });
  });
});

function broadcast(message, except = null) {
  const data = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client !== except && client.readyState === WebSocket.OPEN) client.send(data);
  }
}

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`Serveur lancé sur http://localhost:${port}`));
