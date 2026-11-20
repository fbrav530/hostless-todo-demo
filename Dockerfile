# Hostless 用这个 Dockerfile 构建应用镜像。
# 只用了一个依赖 express（纯 JavaScript），构建不需要编译工具。
FROM node:20-alpine

WORKDIR /app

# 先只复制依赖清单装依赖，这样代码改动时可以复用缓存层。
COPY package*.json ./
RUN npm install --omit=dev

COPY . .

# 应用监听 PORT 环境变量，本地默认 3000。
EXPOSE 3000

CMD ["npm", "start"]
