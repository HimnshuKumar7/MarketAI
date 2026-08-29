// Base URL of the FastAPI backend. Configure via `frontend/.env`:
//   VITE_API_URL=http://localhost:8000
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function parseJsonSafe(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function startRun(productIdea) {
  const response = await fetch(`${API_URL}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product_idea: productIdea }),
  })
  const data = await parseJsonSafe(response)
  if (!response.ok) {
    return { status: 'error', message: data?.detail || 'Failed to start the pipeline.' }
  }
  return data
}

export async function getStatus(jobId) {
  const response = await fetch(`${API_URL}/status/${jobId}`)
  return parseJsonSafe(response)
}

export async function getHistory() {
  const response = await fetch(`${API_URL}/history`)
  return parseJsonSafe(response)
}

export async function getReport(reportId) {
  const response = await fetch(`${API_URL}/report/${reportId}`)
  const data = await parseJsonSafe(response)
  if (!response.ok) {
    return { status: 'error', message: data?.detail || 'Report not found.' }
  }
  return data
}

export function downloadReportUrl(reportId) {
  return `${API_URL}/download/${reportId}`
}

export { API_URL }
