import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { spawn, exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { v4 as uuidv4 } from 'uuid';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8080;
const MC_DIR = path.join(__dirname, 'minecraft');
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'dist')));

let mcProcess = null;
let serverStatus = 'stopped';
let consoleLogs = [];
let wsClients = [];

const loadData = () => {
  if (fs.existsSync(DATA_FILE)) {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  }
  return { users: [], servers: [], settings: { maxRam: 768, minRam: 512 } };
};

const saveData = (data) => {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
};

const broadcast = (type, data) => {
  const msg = JSON.stringify({ type, data });
  wsClients.forEach(ws => {
    if (ws.readyState === 1) ws.send(msg);
  });
};

const downloadServer = async () => {
  if (!fs.existsSync(MC_DIR)) fs.mkdirSync(MC_DIR, { recursive: true });
  const jarPath = path.join(MC_DIR, 'server.jar');
  if (fs.existsSync(jarPath)) return true;
  
  const url = 'https://launcher.mojang.com/v1/objects/1b557e7b033b583cd9f66746b7a9ab1ec1673ced/server.jar';
  
  return new Promise((resolve) => {
    exec(`curl -L -o "${jarPath}" "${url}"`, (err) => {
      if (err) {
        console.error('Download error:', err);
        resolve(false);
      } else {
        fs.writeFileSync(path.join(MC_DIR, 'eula.txt'), 'eula=true');
        resolve(true);
      }
    });
  });
};

const createServerProperties = (config = {}) => {
  const props = `server-port=25565
gamemode=${config.gamemode || 'survival'}
difficulty=${config.difficulty || 'normal'}
max-players=${config.maxPlayers || 20}
motd=${config.motd || 'MineHost Server'}
online-mode=${config.onlineMode || 'false'}
pvp=${config.pvp || 'true'}
spawn-protection=0
view-distance=8
level-name=world
level-seed=${config.seed || ''}
white-list=false
enable-command-block=true`;
  fs.writeFileSync(path.join(MC_DIR, 'server.properties'), props);
};

app.post('/api/auth/register', (req, res) => {
  const { username, password, email } = req.body;
  const data = loadData();
  if (data.users.find(u => u.username === username)) {
    return res.status(400).json({ error: 'User exists' });
  }
  const user = { id: uuidv4(), username, password, email, createdAt: Date.now() };
  data.users.push(user);
  saveData(data);
  res.json({ token: user.id, user: { id: user.id, username, email } });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const data = loadData();
  const user = data.users.find(u => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ token: user.id, user: { id: user.id, username: user.username, email: user.email } });
});

app.get('/api/server/status', (req, res) => {
  const data = loadData();
  res.json({
    status: serverStatus,
    ip: process.env.RAILWAY_TCP_PROXY_DOMAIN || 'metro.proxy.rlwy.net',
    port: process.env.RAILWAY_TCP_PROXY_PORT || '22521',
    version: '1.16.5',
    maxRam: data.settings.maxRam,
    logs: consoleLogs.slice(-100)
  });
});

app.post('/api/server/create', async (req, res) => {
  const config = req.body;
  serverStatus = 'installing';
  broadcast('status', { status: serverStatus });
  
  const downloaded = await downloadServer();
  if (!downloaded) {
    serverStatus = 'error';
    return res.status(500).json({ error: 'Failed to download server' });
  }
  
  createServerProperties(config);
  serverStatus = 'stopped';
  broadcast('status', { status: serverStatus });
  
  const data = loadData();
  data.servers.push({ id: uuidv4(), config, createdAt: Date.now() });
  saveData(data);
  
  res.json({ success: true, message: 'Server created' });
});

app.post('/api/server/start', async (req, res) => {
  if (mcProcess) return res.status(400).json({ error: 'Server already running' });
  
  const jarPath = path.join(MC_DIR, 'server.jar');
  if (!fs.existsSync(jarPath)) {
    return res.status(400).json({ error: 'Server not installed' });
  }
  
  const data = loadData();
  serverStatus = 'starting';
  broadcast('status', { status: serverStatus });
  consoleLogs = [];
  
  mcProcess = spawn('java', [
    `-Xmx${data.settings.maxRam}M`,
    `-Xms${data.settings.minRam}M`,
    '-jar', 'server.jar', 'nogui'
  ], { cwd: MC_DIR });
  
  mcProcess.stdout.on('data', (d) => {
    const line = d.toString();
    consoleLogs.push(line);
    broadcast('console', { line });
    if (line.includes('Done')) {
      serverStatus = 'running';
      broadcast('status', { status: serverStatus });
    }
  });
  
  mcProcess.stderr.on('data', (d) => {
    const line = d.toString();
    consoleLogs.push(line);
    broadcast('console', { line });
  });
  
  mcProcess.on('close', () => {
    mcProcess = null;
    serverStatus = 'stopped';
    broadcast('status', { status: serverStatus });
  });
  
  res.json({ success: true });
});

app.post('/api/server/stop', (req, res) => {
  if (!mcProcess) return res.status(400).json({ error: 'Server not running' });
  mcProcess.stdin.write('stop\n');
  res.json({ success: true });
});

app.post('/api/server/command', (req, res) => {
  if (!mcProcess) return res.status(400).json({ error: 'Server not running' });
  const { command } = req.body;
  mcProcess.stdin.write(command + '\n');
  res.json({ success: true });
});

app.get('/api/files', (req, res) => {
  const requestedPath = req.query.path || '';
  const fullPath = path.join(MC_DIR, requestedPath);
  
  if (!fs.existsSync(fullPath)) {
    return res.json({ files: [], path: requestedPath });
  }
  
  const items = fs.readdirSync(fullPath);
  const files = items.map(name => {
    const itemPath = path.join(fullPath, name);
    const stat = fs.statSync(itemPath);
    return {
      name,
      type: stat.isDirectory() ? 'folder' : 'file',
      size: stat.size,
      modified: stat.mtime
    };
  });
  
  res.json({ files, path: requestedPath });
});

app.get('/api/files/read', (req, res) => {
  const filePath = path.join(MC_DIR, req.query.path || '');
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return res.status(404).json({ error: 'File not found' });
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  res.json({ content, path: req.query.path });
});

app.post('/api/files/write', (req, res) => {
  const { path: filePath, content } = req.body;
  const fullPath = path.join(MC_DIR, filePath);
  fs.writeFileSync(fullPath, content);
  res.json({ success: true });
});

app.post('/api/files/create', (req, res) => {
  const { path: filePath, type } = req.body;
  const fullPath = path.join(MC_DIR, filePath);
  if (type === 'folder') {
    fs.mkdirSync(fullPath, { recursive: true });
  } else {
    fs.writeFileSync(fullPath, '');
  }
  res.json({ success: true });
});

app.delete('/api/files', (req, res) => {
  const filePath = path.join(MC_DIR, req.query.path || '');
  if (fs.existsSync(filePath)) {
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      fs.rmSync(filePath, { recursive: true });
    } else {
      fs.unlinkSync(filePath);
    }
  }
  res.json({ success: true });
});

app.post('/api/settings', (req, res) => {
  const data = loadData();
  data.settings = { ...data.settings, ...req.body };
  saveData(data);
  res.json({ success: true, settings: data.settings });
});

app.get('/api/settings', (req, res) => {
  const data = loadData();
  res.json(data.settings);
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  wsClients.push(ws);
  ws.send(JSON.stringify({ type: 'status', data: { status: serverStatus } }));
  ws.on('close', () => {
    wsClients = wsClients.filter(c => c !== ws);
  });
});

server.listen(PORT, () => {
  console.log(`MineHost running on port ${PORT}`);
  if (!fs.existsSync(DATA_FILE)) saveData({ users: [], servers: [], settings: { maxRam: 768, minRam: 512 } });
});
