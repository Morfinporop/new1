import { useState, useEffect, useRef } from 'react'

const API = ''

type User = { id: string; username: string; email: string }
type ServerStatus = { status: string; ip: string; port: string; version: string; maxRam: number; logs: string[] }
type FileItem = { name: string; type: string; size: number; modified: string }

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'))
  
  useEffect(() => {
    if (token) {
      const saved = localStorage.getItem('user')
      if (saved) setUser(JSON.parse(saved))
    }
  }, [])
  
  const handleLogin = (u: User, t: string) => {
    setUser(u)
    setToken(t)
    localStorage.setItem('token', t)
    localStorage.setItem('user', JSON.stringify(u))
  }
  
  const handleLogout = () => {
    setUser(null)
    setToken(null)
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }
  
  if (!user) return <AuthPage onLogin={handleLogin} />
  return <Dashboard user={user} onLogout={handleLogout} />
}

function AuthPage({ onLogin }: { onLogin: (u: User, t: string) => void }) {
  const [isLogin, setIsLogin] = useState(true)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    
    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register'
      const body = isLogin ? { username, password } : { username, password, email }
      const res = await fetch(API + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      onLogin(data.user, data.token)
    } catch (err: any) {
      setError(err.message)
    }
    setLoading(false)
  }
  
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="glass-card w-full max-w-md p-8 fade-in">
        <div className="text-center mb-8">
          <div className="text-5xl mb-4">⛏️</div>
          <h1 className="text-3xl font-bold mb-2">MineHost</h1>
          <p className="text-white/60">Minecraft Server Hosting</p>
        </div>
        
        <div className="flex gap-2 mb-6">
          <button 
            className={`flex-1 py-3 rounded-xl font-medium transition ${isLogin ? 'bg-white/20' : 'bg-transparent'}`}
            onClick={() => setIsLogin(true)}
          >Вход</button>
          <button 
            className={`flex-1 py-3 rounded-xl font-medium transition ${!isLogin ? 'bg-white/20' : 'bg-transparent'}`}
            onClick={() => setIsLogin(false)}
          >Регистрация</button>
        </div>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Имя пользователя"
            className="glass-input"
            value={username}
            onChange={e => setUsername(e.target.value)}
            required
          />
          {!isLogin && (
            <input
              type="email"
              placeholder="Email"
              className="glass-input"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          )}
          <input
            type="password"
            placeholder="Пароль"
            className="glass-input"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? <div className="loader w-5 h-5 border-2" /> : (isLogin ? 'Войти' : 'Создать аккаунт')}
          </button>
        </form>
      </div>
    </div>
  )
}

function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [page, setPage] = useState('dashboard')
  const [status, setStatus] = useState<ServerStatus | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const ws = useRef<WebSocket | null>(null)
  
  useEffect(() => {
    fetchStatus()
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    ws.current = new WebSocket(`${protocol}//${window.location.host}/ws`)
    ws.current.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      if (msg.type === 'status') setStatus(s => s ? { ...s, status: msg.data.status } : s)
      if (msg.type === 'console') setLogs(l => [...l, msg.data.line].slice(-200))
    }
    return () => ws.current?.close()
  }, [])
  
  const fetchStatus = async () => {
    const res = await fetch(API + '/api/server/status')
    const data = await res.json()
    setStatus(data)
    setLogs(data.logs || [])
  }
  
  const nav = [
    { id: 'dashboard', icon: '📊', label: 'Панель' },
    { id: 'console', icon: '💻', label: 'Консоль' },
    { id: 'files', icon: '📁', label: 'Файлы' },
    { id: 'settings', icon: '⚙️', label: 'Настройки' },
    { id: 'create', icon: '➕', label: 'Создать сервер' }
  ]
  
  return (
    <div className="min-h-screen panel-bg flex">
      <aside className="sidebar w-64 min-h-screen">
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="text-3xl">⛏️</div>
            <div>
              <h1 className="font-bold text-lg">MineHost</h1>
              <p className="text-white/50 text-sm">v1.0.0</p>
            </div>
          </div>
        </div>
        
        <nav className="py-4">
          {nav.map(item => (
            <div
              key={item.id}
              className={`nav-item ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
            >
              <span className="text-xl">{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </nav>
        
        <div className="absolute bottom-0 left-0 w-64 p-4 border-t border-white/10">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center font-bold">
              {user.username[0].toUpperCase()}
            </div>
            <div>
              <p className="font-medium">{user.username}</p>
              <p className="text-white/50 text-sm">{user.email}</p>
            </div>
          </div>
          <button onClick={onLogout} className="btn btn-secondary w-full text-sm">Выйти</button>
        </div>
      </aside>
      
      <main className="flex-1 p-8 overflow-auto">
        {page === 'dashboard' && <DashboardPage status={status} fetchStatus={fetchStatus} />}
        {page === 'console' && <ConsolePage status={status} logs={logs} />}
        {page === 'files' && <FilesPage />}
        {page === 'settings' && <SettingsPage status={status} fetchStatus={fetchStatus} />}
        {page === 'create' && <CreatePage fetchStatus={fetchStatus} setPage={setPage} />}
      </main>
    </div>
  )
}

function DashboardPage({ status, fetchStatus }: { status: ServerStatus | null; fetchStatus: () => void }) {
  const [loading, setLoading] = useState('')
  
  const handleAction = async (action: string) => {
    setLoading(action)
    await fetch(API + `/api/server/${action}`, { method: 'POST' })
    setTimeout(fetchStatus, 1000)
    setLoading('')
  }
  
  const statusClass = status?.status === 'running' ? 'status-running' : 
                      status?.status === 'starting' ? 'status-starting' : 'status-stopped'
  const statusText: Record<string, string> = {
    running: 'Работает',
    stopped: 'Остановлен',
    starting: 'Запускается',
    installing: 'Установка',
    error: 'Ошибка'
  }
  
  return (
    <div className="fade-in">
      <h2 className="text-3xl font-bold mb-8">Панель управления</h2>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <span className="text-white/60">Статус</span>
            <div className={`status-dot ${statusClass}`} />
          </div>
          <p className="text-2xl font-bold">{statusText[status?.status || 'stopped'] || status?.status}</p>
        </div>
        
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <span className="text-white/60">IP Адрес</span>
            <span className="tag">TCP</span>
          </div>
          <p className="text-lg font-mono">{status?.ip}:{status?.port}</p>
        </div>
        
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <span className="text-white/60">Версия</span>
            <span className="tag">Java</span>
          </div>
          <p className="text-2xl font-bold">{status?.version || '1.16.5'}</p>
        </div>
      </div>
      
      <div className="glass-card p-6 mb-8">
        <h3 className="text-xl font-bold mb-6">Управление сервером</h3>
        <div className="flex flex-wrap gap-4">
          <button 
            className="btn btn-primary"
            onClick={() => handleAction('start')}
            disabled={status?.status === 'running' || loading === 'start'}
          >
            {loading === 'start' ? <div className="loader w-5 h-5 border-2" /> : '▶️'} Запустить
          </button>
          <button 
            className="btn btn-danger"
            onClick={() => handleAction('stop')}
            disabled={status?.status !== 'running' || loading === 'stop'}
          >
            {loading === 'stop' ? <div className="loader w-5 h-5 border-2" /> : '⏹️'} Остановить
          </button>
        </div>
      </div>
      
      <div className="glass-card p-6">
        <h3 className="text-xl font-bold mb-4">Информация для подключения</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <p className="text-white/60 mb-2">Адрес сервера</p>
            <div className="glass-input flex items-center justify-between">
              <span className="font-mono">{status?.ip}:{status?.port}</span>
              <button 
                onClick={() => navigator.clipboard.writeText(`${status?.ip}:${status?.port}`)}
                className="text-emerald-400 hover:text-emerald-300"
              >📋</button>
            </div>
          </div>
          <div>
            <p className="text-white/60 mb-2">Версия Minecraft</p>
            <div className="glass-input">
              <span className="font-mono">1.16.5</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ConsolePage({ status, logs }: { status: ServerStatus | null; logs: string[] }) {
  const [command, setCommand] = useState('')
  const consoleRef = useRef<HTMLDivElement>(null)
  
  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight
    }
  }, [logs])
  
  const sendCommand = async () => {
    if (!command.trim()) return
    await fetch(API + '/api/server/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command })
    })
    setCommand('')
  }
  
  return (
    <div className="fade-in">
      <h2 className="text-3xl font-bold mb-8">Консоль сервера</h2>
      
      <div className="glass-card p-6">
        <div className="flex items-center gap-4 mb-4">
          <div className={`status-dot ${status?.status === 'running' ? 'status-running' : 'status-stopped'}`} />
          <span className="text-white/60">{status?.status === 'running' ? 'Сервер работает' : 'Сервер остановлен'}</span>
        </div>
        
        <div ref={consoleRef} className="console mb-4">
          {logs.length === 0 ? (
            <p className="text-white/40">Консоль пуста. Запустите сервер для просмотра логов.</p>
          ) : (
            logs.map((line, i) => (
              <div key={i} className="text-green-400/90">{line}</div>
            ))
          )}
        </div>
        
        <div className="flex gap-4">
          <input
            type="text"
            className="glass-input flex-1"
            placeholder="Введите команду..."
            value={command}
            onChange={e => setCommand(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && sendCommand()}
            disabled={status?.status !== 'running'}
          />
          <button 
            className="btn btn-primary"
            onClick={sendCommand}
            disabled={status?.status !== 'running'}
          >
            Отправить
          </button>
        </div>
      </div>
    </div>
  )
}

function FilesPage() {
  const [files, setFiles] = useState<FileItem[]>([])
  const [currentPath, setCurrentPath] = useState('')
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [fileContent, setFileContent] = useState('')
  const [editing, setEditing] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<'file' | 'folder'>('file')
  const [showNew, setShowNew] = useState(false)
  
  useEffect(() => {
    fetchFiles()
  }, [currentPath])
  
  const fetchFiles = async () => {
    const res = await fetch(API + `/api/files?path=${encodeURIComponent(currentPath)}`)
    const data = await res.json()
    setFiles(data.files)
  }
  
  const openFile = async (file: FileItem) => {
    if (file.type === 'folder') {
      setCurrentPath(currentPath ? `${currentPath}/${file.name}` : file.name)
      setSelectedFile(null)
      setEditing(false)
    } else {
      const res = await fetch(API + `/api/files/read?path=${encodeURIComponent(currentPath ? `${currentPath}/${file.name}` : file.name)}`)
      const data = await res.json()
      setFileContent(data.content)
      setSelectedFile(file.name)
      setEditing(false)
    }
  }
  
  const goUp = () => {
    const parts = currentPath.split('/')
    parts.pop()
    setCurrentPath(parts.join('/'))
    setSelectedFile(null)
  }
  
  const saveFile = async () => {
    const path = currentPath ? `${currentPath}/${selectedFile}` : selectedFile
    await fetch(API + '/api/files/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, content: fileContent })
    })
    setEditing(false)
  }
  
  const createNew = async () => {
    if (!newName.trim()) return
    const path = currentPath ? `${currentPath}/${newName}` : newName
    await fetch(API + '/api/files/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, type: newType })
    })
    setShowNew(false)
    setNewName('')
    fetchFiles()
  }
  
  const deleteFile = async (name: string) => {
    if (!confirm(`Удалить ${name}?`)) return
    const path = currentPath ? `${currentPath}/${name}` : name
    await fetch(API + `/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' })
    fetchFiles()
    if (selectedFile === name) {
      setSelectedFile(null)
    }
  }
  
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  }
  
  return (
    <div className="fade-in">
      <h2 className="text-3xl font-bold mb-8">Файловый менеджер</h2>
      
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              {currentPath && (
                <button onClick={goUp} className="btn btn-secondary py-2 px-3">⬆️</button>
              )}
              <span className="text-white/60 font-mono">/{currentPath || ''}</span>
            </div>
            <button onClick={() => setShowNew(true)} className="btn btn-primary py-2 px-4">+ Создать</button>
          </div>
          
          {showNew && (
            <div className="glass p-4 mb-4">
              <div className="flex gap-4 mb-3">
                <button 
                  className={`flex-1 py-2 rounded-lg ${newType === 'file' ? 'bg-white/20' : ''}`}
                  onClick={() => setNewType('file')}
                >📄 Файл</button>
                <button 
                  className={`flex-1 py-2 rounded-lg ${newType === 'folder' ? 'bg-white/20' : ''}`}
                  onClick={() => setNewType('folder')}
                >📁 Папка</button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  className="glass-input flex-1"
                  placeholder="Название..."
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                />
                <button onClick={createNew} className="btn btn-primary">✓</button>
                <button onClick={() => setShowNew(false)} className="btn btn-secondary">✕</button>
              </div>
            </div>
          )}
          
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {files.length === 0 ? (
              <p className="text-white/40 text-center py-8">Папка пуста</p>
            ) : (
              files.map(file => (
                <div key={file.name} className="file-item group">
                  <span className="text-xl">{file.type === 'folder' ? '📁' : '📄'}</span>
                  <div className="flex-1" onClick={() => openFile(file)}>
                    <p className="font-medium">{file.name}</p>
                    <p className="text-white/40 text-sm">{formatSize(file.size)}</p>
                  </div>
                  <button 
                    onClick={() => deleteFile(file.name)}
                    className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300"
                  >🗑️</button>
                </div>
              ))
            )}
          </div>
        </div>
        
        <div className="glass-card p-6">
          {selectedFile ? (
            <>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold">{selectedFile}</h3>
                <div className="flex gap-2">
                  {editing ? (
                    <>
                      <button onClick={saveFile} className="btn btn-primary py-2 px-4">💾 Сохранить</button>
                      <button onClick={() => setEditing(false)} className="btn btn-secondary py-2 px-4">Отмена</button>
                    </>
                  ) : (
                    <button onClick={() => setEditing(true)} className="btn btn-secondary py-2 px-4">✏️ Редактировать</button>
                  )}
                </div>
              </div>
              <textarea
                className="w-full h-80 bg-black/50 rounded-xl p-4 font-mono text-sm text-green-400 resize-none border border-white/10 focus:outline-none focus:border-emerald-500/50"
                value={fileContent}
                onChange={e => setFileContent(e.target.value)}
                readOnly={!editing}
              />
            </>
          ) : (
            <div className="flex items-center justify-center h-80 text-white/40">
              Выберите файл для просмотра
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SettingsPage({ status, fetchStatus }: { status: ServerStatus | null; fetchStatus: () => void }) {
  const [settings, setSettings] = useState({ maxRam: 768, minRam: 512 })
  const [saving, setSaving] = useState(false)
  
  useEffect(() => {
    fetch(API + '/api/settings')
      .then(res => res.json())
      .then(setSettings)
  }, [])
  
  const save = async () => {
    setSaving(true)
    await fetch(API + '/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    })
    fetchStatus()
    setSaving(false)
  }
  
  return (
    <div className="fade-in">
      <h2 className="text-3xl font-bold mb-8">Настройки сервера</h2>
      
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card p-6">
          <h3 className="text-xl font-bold mb-6">Ресурсы</h3>
          
          <div className="space-y-6">
            <div>
              <label className="block text-white/60 mb-2">Максимум RAM (MB)</label>
              <input
                type="number"
                className="glass-input"
                value={settings.maxRam}
                onChange={e => setSettings({ ...settings, maxRam: Number(e.target.value) })}
                max={768}
              />
              <p className="text-white/40 text-sm mt-1">Лимит: 768 MB</p>
            </div>
            
            <div>
              <label className="block text-white/60 mb-2">Минимум RAM (MB)</label>
              <input
                type="number"
                className="glass-input"
                value={settings.minRam}
                onChange={e => setSettings({ ...settings, minRam: Number(e.target.value) })}
                max={settings.maxRam}
              />
            </div>
          </div>
          
          <button onClick={save} className="btn btn-primary mt-6" disabled={saving}>
            {saving ? <div className="loader w-5 h-5 border-2" /> : 'Сохранить'}
          </button>
        </div>
        
        <div className="glass-card p-6">
          <h3 className="text-xl font-bold mb-6">Информация о сервере</h3>
          
          <div className="space-y-4">
            <div className="flex justify-between py-3 border-b border-white/10">
              <span className="text-white/60">Версия</span>
              <span className="font-bold">1.16.5</span>
            </div>
            <div className="flex justify-between py-3 border-b border-white/10">
              <span className="text-white/60">Ядро</span>
              <span className="font-bold">Vanilla</span>
            </div>
            <div className="flex justify-between py-3 border-b border-white/10">
              <span className="text-white/60">IP</span>
              <span className="font-mono">{status?.ip}:{status?.port}</span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-white/60">Статус</span>
              <span className={`font-bold ${status?.status === 'running' ? 'text-emerald-400' : 'text-red-400'}`}>
                {status?.status === 'running' ? 'Онлайн' : 'Оффлайн'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function CreatePage({ fetchStatus, setPage }: { fetchStatus: () => void; setPage: (p: string) => void }) {
  const [config, setConfig] = useState({
    gamemode: 'survival',
    difficulty: 'normal',
    maxPlayers: 20,
    motd: 'MineHost Server',
    onlineMode: 'false',
    pvp: 'true',
    seed: ''
  })
  const [creating, setCreating] = useState(false)
  const [status, setStatus] = useState('')
  
  const create = async () => {
    setCreating(true)
    setStatus('Скачивание сервера...')
    
    const res = await fetch(API + '/api/server/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    })
    
    if (res.ok) {
      setStatus('Сервер успешно создан!')
      fetchStatus()
      setTimeout(() => setPage('dashboard'), 2000)
    } else {
      setStatus('Ошибка создания сервера')
    }
    setCreating(false)
  }
  
  return (
    <div className="fade-in">
      <h2 className="text-3xl font-bold mb-8">Создание сервера</h2>
      
      <div className="glass-card p-8 max-w-2xl">
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <label className="block text-white/60 mb-2">Режим игры</label>
            <select
              className="glass-input"
              value={config.gamemode}
              onChange={e => setConfig({ ...config, gamemode: e.target.value })}
            >
              <option value="survival">Выживание</option>
              <option value="creative">Креатив</option>
              <option value="adventure">Приключение</option>
              <option value="spectator">Наблюдатель</option>
            </select>
          </div>
          
          <div>
            <label className="block text-white/60 mb-2">Сложность</label>
            <select
              className="glass-input"
              value={config.difficulty}
              onChange={e => setConfig({ ...config, difficulty: e.target.value })}
            >
              <option value="peaceful">Мирная</option>
              <option value="easy">Легкая</option>
              <option value="normal">Нормальная</option>
              <option value="hard">Сложная</option>
            </select>
          </div>
          
          <div>
            <label className="block text-white/60 mb-2">Макс. игроков</label>
            <input
              type="number"
              className="glass-input"
              value={config.maxPlayers}
              onChange={e => setConfig({ ...config, maxPlayers: Number(e.target.value) })}
              min={1}
              max={100}
            />
          </div>
          
          <div>
            <label className="block text-white/60 mb-2">Сид мира</label>
            <input
              type="text"
              className="glass-input"
              placeholder="Случайный"
              value={config.seed}
              onChange={e => setConfig({ ...config, seed: e.target.value })}
            />
          </div>
          
          <div className="md:col-span-2">
            <label className="block text-white/60 mb-2">Описание сервера (MOTD)</label>
            <input
              type="text"
              className="glass-input"
              value={config.motd}
              onChange={e => setConfig({ ...config, motd: e.target.value })}
            />
          </div>
          
          <div>
            <label className="block text-white/60 mb-2">PVP</label>
            <div 
              className={`toggle ${config.pvp === 'true' ? 'active' : ''}`}
              onClick={() => setConfig({ ...config, pvp: config.pvp === 'true' ? 'false' : 'true' })}
            />
          </div>
          
          <div>
            <label className="block text-white/60 mb-2">Лицензия Minecraft</label>
            <div 
              className={`toggle ${config.onlineMode === 'true' ? 'active' : ''}`}
              onClick={() => setConfig({ ...config, onlineMode: config.onlineMode === 'true' ? 'false' : 'true' })}
            />
          </div>
        </div>
        
        {status && (
          <div className="mt-6 p-4 rounded-xl bg-white/10 text-center">
            {creating && <div className="loader mx-auto mb-2" />}
            <p>{status}</p>
          </div>
        )}
        
        <button onClick={create} className="btn btn-primary w-full mt-6" disabled={creating}>
          {creating ? 'Создание...' : '🚀 Создать сервер'}
        </button>
        
        <div className="mt-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
          <h4 className="font-bold text-emerald-400 mb-2">ℹ️ Информация</h4>
          <ul className="text-sm text-white/70 space-y-1">
            <li>• Версия: Minecraft 1.16.5 (Vanilla)</li>
            <li>• RAM: 768 MB (лимит Railway)</li>
            <li>• TCP Proxy: metro.proxy.rlwy.net:22521</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default App
