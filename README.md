# Universal File Converter

免费在线文件转换器，支持本地图片、PDF、音视频、JSON、CSV 转换，并通过后端安全代理实现 Office 转 PDF。

## 本地启动

```powershell
$env:CLOUDMERSIVE_API_KEY="your_api_key"
$env:SITE_URL="http://localhost:3000"
npm install
npm start
```

打开 `http://localhost:3000`。

## 公网部署

部署到 Render、Railway、Fly.io 或任何支持 Node.js 的平台。

必须配置环境变量：

- `CLOUDMERSIVE_API_KEY`
- `SITE_URL`，例如 `https://your-domain.com`

部署后确认：

- `https://your-domain.com/`
- `https://your-domain.com/robots.txt`
- `https://your-domain.com/sitemap.xml`
- `https://your-domain.com/api/health`
