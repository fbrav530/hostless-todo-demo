const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();

// Hostless 会把端口放在 PORT 环境变量里，应用必须监听它，并且绑定 0.0.0.0。
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'todos.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function saveTodos(todos) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(todos, null, 2));
}

function loadTodos() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      // 第一次启动时放三条示例，页面打开就不是空的。
      const seed = [
        { id: 1, text: '把这个待办应用部署到 Hostless', done: false, createdAt: new Date().toISOString() },
        { id: 2, text: '给视频写一个拍摄大纲', done: false, createdAt: new Date().toISOString() },
        { id: 3, text: '喝一杯水，休息一下', done: true, createdAt: new Date().toISOString() },
      ];
      saveTodos(seed);
      return seed;
    }
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    console.error('读取待办数据失败', e);
    return [];
  }
}

let todos = loadTodos();
let nextId = todos.reduce((m, t) => Math.max(m, t.id), 0) + 1;

// 健康检查接口，Hostless 用它确认应用已经启动。
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// 列出全部待办
app.get('/api/todos', (req, res) => res.json(todos));

// 新增一条待办
app.post('/api/todos', (req, res) => {
  const text = (req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: '内容不能为空' });
  const todo = { id: nextId++, text, done: false, createdAt: new Date().toISOString() };
  todos.push(todo);
  saveTodos(todos);
  res.status(201).json(todo);
});

// 修改一条待办（打勾、取消打勾、改文字）
app.patch('/api/todos/:id', (req, res) => {
  const todo = todos.find((t) => t.id === Number(req.params.id));
  if (!todo) return res.status(404).json({ error: '找不到这条待办' });
  if (typeof req.body.done === 'boolean') todo.done = req.body.done;
  if (typeof req.body.text === 'string' && req.body.text.trim()) todo.text = req.body.text.trim();
  saveTodos(todos);
  res.json(todo);
});

// 删除一条待办
app.delete('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!todos.some((t) => t.id === id)) return res.status(404).json({ error: '找不到这条待办' });
  todos = todos.filter((t) => t.id !== id);
  saveTodos(todos);
  res.status(204).end();
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`待办应用已启动，监听端口 ${PORT}`);
});
