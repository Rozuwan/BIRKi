import express from 'express'

const app = express()
const port = process.env.PORT || 5000

app.use(express.json())
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))

app.listen(port, () => console.log(`Server on http://localhost:${port}`))
