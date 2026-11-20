const listEl = document.getElementById('todo-list');
const formEl = document.getElementById('add-form');
const inputEl = document.getElementById('new-todo');
const counterEl = document.getElementById('counter');
const clearDoneBtn = document.getElementById('clear-done');

let todos = [];
let filter = 'all';

async function loadTodos() {
  const res = await fetch('/api/todos');
  todos = await res.json();
  render();
}

function render() {
  const visible = todos.filter((t) =>
    filter === 'all' ? true : filter === 'active' ? !t.done : t.done
  );

  listEl.innerHTML = '';
  if (visible.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = filter === 'all' ? '还没有待办，添加第一件吧' : '这里没有符合条件的待办';
    listEl.appendChild(li);
  }

  for (const todo of visible) {
    const li = document.createElement('li');
    if (todo.done) li.className = 'done';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = todo.done;
    checkbox.addEventListener('change', () => toggleTodo(todo.id, checkbox.checked));

    const span = document.createElement('span');
    span.className = 'text';
    span.textContent = todo.text;

    const del = document.createElement('button');
    del.className = 'del';
    del.type = 'button';
    del.textContent = '×';
    del.title = '删除';
    del.addEventListener('click', () => deleteTodo(todo.id));

    li.append(checkbox, span, del);
    listEl.appendChild(li);
  }

  const left = todos.filter((t) => !t.done).length;
  counterEl.textContent = `还剩 ${left} 项 / 共 ${todos.length} 项`;
}

async function toggleTodo(id, done) {
  await fetch(`/api/todos/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done }),
  });
  await loadTodos();
}

async function deleteTodo(id) {
  await fetch(`/api/todos/${id}`, { method: 'DELETE' });
  await loadTodos();
}

formEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = inputEl.value.trim();
  if (!text) return;
  await fetch('/api/todos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  inputEl.value = '';
  await loadTodos();
});

document.querySelectorAll('.filters [data-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filters [data-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    filter = btn.dataset.filter;
    render();
  });
});

clearDoneBtn.addEventListener('click', async () => {
  const done = todos.filter((t) => t.done);
  await Promise.all(done.map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' })));
  await loadTodos();
});

loadTodos();
