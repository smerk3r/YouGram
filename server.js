require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false });
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (id BIGSERIAL PRIMARY KEY, username VARCHAR(24) UNIQUE NOT NULL, password_hash TEXT NOT NULL, display_name VARCHAR(48) NOT NULL, role VARCHAR(16) NOT NULL DEFAULT 'user', blocked BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS conversations (id BIGSERIAL PRIMARY KEY, title VARCHAR(80), kind VARCHAR(12) NOT NULL DEFAULT 'direct', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS conversation_members (conversation_id BIGINT REFERENCES conversations(id) ON DELETE CASCADE, user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (conversation_id,user_id));
    CREATE TABLE IF NOT EXISTS messages (id BIGSERIAL PRIMARY KEY, conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE INDEX IF NOT EXISTS messages_conversation_id_id_idx ON messages(conversation_id,id);
  `);
  await pool.query("UPDATE users SET role='owner' WHERE username='smerk'");
}
function tokenFor(user) { return jwt.sign({ id: user.id, username: user.username, role: user.role }, process.env.JWT_SECRET, { expiresIn: "30d" }); }
function auth(req,res,next) {
  try {
    const raw = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const payload = jwt.verify(raw, process.env.JWT_SECRET);
    req.user = payload; next();
  } catch { res.status(401).json({ error: "Нужно войти в аккаунт" }); }
}
function owner(req,res,next) { if (req.user.role !== "owner") return res.status(403).json({ error: "Только владелец" }); next(); }

app.get("/api/health", async (_req,res) => { try { await pool.query("SELECT 1"); res.json({ ok: true, database: "connected", service: "YouGram Online" }); } catch { res.status(503).json({ ok:false, database:"disconnected", error:"База данных не подключена" }); } });
app.post("/api/register", async (req,res) => {
  try {
    const username = String(req.body.username || "").trim().replace(/^@/,"").toLowerCase();
    const password = String(req.body.password || "");
    const displayName = String(req.body.displayName || username).trim().slice(0,48);
    if (!/^[a-z0-9_]{3,24}$/.test(username) || password.length < 8 || password.length > 128) return res.status(400).json({ error: "Ник: 3–24 символа (латиница, цифры, _), пароль: минимум 8 символов" });
    if (!process.env.JWT_SECRET) return res.status(503).json({ error: "Сервер не настроен: отсутствует JWT_SECRET" });
    const role = username === "smerk" ? "owner" : "user";
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query("INSERT INTO users(username,password_hash,display_name,role) VALUES($1,$2,$3,$4) RETURNING id,username,display_name,role", [username,hash,displayName || username,role]);
    const user = rows[0]; res.status(201).json({ token: tokenFor(user), user });
  } catch (e) { console.error("Registration failed:", e); const duplicate = e.code === "23505"; const unavailable = e.code?.startsWith("08") || e.code === "ECONNREFUSED" || e.code === "ENOTFOUND"; res.status(duplicate ? 409 : unavailable ? 503 : 500).json({ error: duplicate ? "Этот ник уже занят. Если это ваш аккаунт — войдите." : unavailable ? "База данных недоступна. Проверьте DATABASE_URL в настройках хостинга." : "Не удалось создать аккаунт. Проверьте настройки сервера." }); }
});
app.post("/api/login", async (req,res) => {
  try {
    const username = String(req.body.username || "").trim().replace(/^@/,"").toLowerCase();
    const { rows } = await pool.query("SELECT * FROM users WHERE username=$1", [username]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(String(req.body.password || ""), user.password_hash))) return res.status(401).json({ error: "Неверный ник или пароль" });
    if (user.blocked) return res.status(403).json({ error: "Аккаунт заблокирован" });
    res.json({ token: tokenFor(user), user: { id:user.id, username:user.username, display_name:user.display_name, role:user.role } });
  } catch (e) { console.error("Login failed:",e); res.status(503).json({error:"Сервер или база данных временно недоступны"}); }
});
app.get("/api/me", auth, async (req,res) => {
  const { rows } = await pool.query("SELECT id,username,display_name,role FROM users WHERE id=$1 AND blocked=false", [req.user.id]);
  if (!rows[0]) return res.status(401).json({error:"Аккаунт недоступен"}); res.json({user:rows[0]});
});
app.get("/api/users", auth, async (_req,res) => {
  const { rows } = await pool.query("SELECT id,username,display_name FROM users WHERE blocked=false ORDER BY username LIMIT 200"); res.json({users:rows});
});
app.post("/api/conversations/direct", auth, async (req,res) => {
  const target = String(req.body.username || "").replace(/^@/,"").toLowerCase();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query("SELECT id FROM users WHERE username=$1 AND blocked=false", [target]);
    if (!found.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({error:"Пользователь не найден"}); }
    const other = found.rows[0].id;
    const existing = await client.query(`SELECT c.id FROM conversations c JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=$1 JOIN conversation_members b ON b.conversation_id=c.id AND b.user_id=$2 WHERE c.kind='direct' LIMIT 1`, [req.user.id,other]);
    let id = existing.rows[0]?.id;
    if (!id) {
      const c = await client.query("INSERT INTO conversations(kind) VALUES('direct') RETURNING id"); id = c.rows[0].id;
      await client.query("INSERT INTO conversation_members(conversation_id,user_id) VALUES($1,$2),($1,$3)", [id,req.user.id,other]);
    }
    await client.query("COMMIT"); res.json({conversationId:id});
  } catch(e) { await client.query("ROLLBACK"); res.status(500).json({error:"Не удалось открыть чат"}); } finally { client.release(); }
});
app.get("/api/conversations", auth, async (req,res) => {
  const { rows } = await pool.query(`SELECT c.id,c.kind,c.title,
    (SELECT json_build_object('username',u.username,'display_name',u.display_name) FROM conversation_members cm2 JOIN users u ON u.id=cm2.user_id WHERE cm2.conversation_id=c.id AND u.id<>$1 LIMIT 1) AS peer,
    (SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
    (SELECT created_at FROM messages m WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_at
    FROM conversations c JOIN conversation_members cm ON cm.conversation_id=c.id WHERE cm.user_id=$1 ORDER BY COALESCE((SELECT MAX(created_at) FROM messages WHERE conversation_id=c.id),c.created_at) DESC`, [req.user.id]);
  res.json({conversations:rows});
});
app.get("/api/conversations/:id/messages", auth, async (req,res) => {
  const id = Number(req.params.id);
  const member = await pool.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [id,req.user.id]);
  if (!member.rowCount) return res.status(403).json({error:"Нет доступа к чату"});
  const { rows } = await pool.query(`SELECT m.id,m.body,m.created_at,u.username,u.display_name FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=$1 ORDER BY m.id DESC LIMIT 100`, [id]);
  res.json({messages:rows.reverse()});
});
app.post("/api/conversations/:id/messages", auth, async (req,res) => {
  const id = Number(req.params.id), body = String(req.body.body || "").trim();
  if (!body || body.length > 4000) return res.status(400).json({error:"Сообщение должно содержать 1–4000 символов"});
  const member = await pool.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [id,req.user.id]);
  if (!member.rowCount) return res.status(403).json({error:"Нет доступа к чату"});
  const { rows } = await pool.query("INSERT INTO messages(conversation_id,sender_id,body) VALUES($1,$2,$3) RETURNING id,body,created_at", [id,req.user.id,body]);
  const message = {...rows[0], username:req.user.username, display_name:req.user.username};
  io.to("conversation:"+id).emit("message", {conversationId:id,message});
  io.emit("inbox-update", {userIds: (await pool.query("SELECT user_id FROM conversation_members WHERE conversation_id=$1",[id])).rows.map(x=>x.user_id)});
  res.json({message});
});
app.post("/api/admin/users/:id/block", auth, owner, async (req,res) => {
  await pool.query("UPDATE users SET blocked=$1 WHERE id=$2 AND username<>'smerk'", [Boolean(req.body.blocked),req.params.id]); res.json({ok:true});
});
app.get("/api/admin/users", auth, owner, async (_req,res) => {
  const { rows } = await pool.query("SELECT id,username,display_name,role,blocked,created_at FROM users ORDER BY created_at DESC LIMIT 500"); res.json({users:rows});
});

io.use((socket,next) => {
  try { socket.user = jwt.verify(socket.handshake.auth?.token || "", process.env.JWT_SECRET); next(); }
  catch { next(new Error("unauthorized")); }
});
io.on("connection", socket => {
  socket.on("join-conversation", async id => {
    const r = await pool.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [Number(id),socket.user.id]);
    if (r.rowCount) socket.join("conversation:"+Number(id));
  });
});
app.get("*", (_req,res) => res.sendFile(path.join(__dirname,"public","index.html")));
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is missing. Add your PostgreSQL connection string in hosting environment variables."); process.exit(1); }
if (!process.env.JWT_SECRET) { console.error("JWT_SECRET is missing. Set a long random secret in hosting environment variables."); process.exit(1); }
initDb().then(() => server.listen(PORT, () => console.log("YouGram listening on "+PORT))).catch(e => { console.error("Database startup failed:",e.message); process.exit(1); });
