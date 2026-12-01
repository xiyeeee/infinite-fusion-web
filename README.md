# infinite-fusion-web

无限融合的三维交互前端，基于 React、TypeScript、Vite 和 React Three Fiber。

## 本地开发

```bash
npm install
npm run dev
```

## 生产构建

```bash
npm run build
npm run preview
```

## 实时点云

首次进入时，在底部输入描述生成概念图；确认后可直接启动图生 3D 任务，并通过 Java WebSocket 在场景中心逐步呈现真实中间点云。任务完成后自动读取后端 GLB 并替换点云，同时提供 GLB 下载。页面不提供本地文件上传控件。

当前使用 Hunyuan3D-2mini 几何模型，GLB 不包含烘焙贴图；前端会用概念图主色生成预览材质并明确标注。真实纹理需要另行接入 Hunyuan3D Paint 模型。

接入文生图后，将图片生成结果的 Data URL 交给 `usePointCloudGeneration().startFromGeneratedImage(dataUrl)`，即可复用相同的任务与点云展示链路。
