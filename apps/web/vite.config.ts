import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 로컬 개발: /api 는 FastAPI(uvicorn, 8000)로 넘긴다. Vercel에서는 vercel.json 이 라우팅한다.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
