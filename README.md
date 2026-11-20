# Hostless 待办应用示例

一个可以在 [Hostless](https://hostless.cloud/) 免费档上部署的全栈待办应用：Node.js + Express，前后端一体，数据保存在应用自带的磁盘里。

打开就能用：添加待办、打勾完成、删除、按“全部 / 进行中 / 已完成”筛选，刷新页面数据不会丢。

## 本地运行

```bash
npm install
npm start
```

然后打开 http://localhost:3000 。

## 部署到 Hostless

1. 把这个仓库推到 GitHub。
2. 在 Hostless 控制台新建一个 App，连接这个 GitHub 仓库，分支选 main。
3. 构建方式选 Docker（仓库里已经有 `Dockerfile` 和 `hostless.yaml`，构建命令和健康检查都配好了），点部署。
4. 部署完成后打开分配的地址，就能看到这个待办应用。

## 关键点

- 应用监听 `PORT` 环境变量，绑定 `0.0.0.0`，这是 Hostless 的运行要求，见 `server.js`。
- 健康检查接口是 `GET /health`，配置在 `hostless.yaml` 里。
- 数据存在 `data/todos.json`，在应用自带的临时磁盘上；重新部署后会重置，正式用请接 Hostless 的托管数据库。
- 免费档是全账号共享池（0.5 核 / 1GB 内存），`hostless.yaml` 里的副本数和规格都收在这个池子以内。
