import { useEffect, useRef, useState } from 'react'
import { marked } from 'marked'
import { startRun, getStatus, getHistory, getReport, downloadReportUrl } from './api'
import {
  SunIcon,
  MoonIcon,
  LogoIcon,
  HomeIcon,
  HistoryIcon,
  PenIcon,
  GenerateIcon,
  SpinIcon,
  agentIcons,
  LoadingLogoIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  PlusIcon,
  ArrowRightIcon,
  ClockIcon,
  ErrorIcon,
} from './icons'

const AGENT_META = [
  { name: 'Market Research Specialist', blurb: 'Analyzes market size, growth trends, and technology adoption patterns' },
  { name: 'Competitive Intelligence Analyst', blurb: 'Maps the competitive landscape and identifies strategic gaps' },
  { name: 'Customer Insights Researcher', blurb: 'Develops personas, pain points, and acquisition strategies' },
  { name: 'Product Strategy Advisor', blurb: 'Designs MVP features, differentiation, and product roadmap' },
  { name: 'Business Analyst & Synthesizer', blurb: 'Creates the final investment memo with pricing and projections' },
]

const LOADING_STATUSES = [
  'Analyzing markets...',
  'Mapping competitors...',
  'Building personas...',
  'Designing strategy...',
  'Writing report...',
]

const LOADING_DESCRIPTIONS = [
  'Agent 1 is analyzing market size, growth trends, and industry dynamics...',
  'Agent 2 is mapping the competitive landscape and identifying gaps...',
  'Agent 3 is developing customer personas and pain point analysis...',
  'Agent 4 is designing product strategy and MVP roadmap...',
  'Agent 5 is synthesizing everything into a comprehensive report...',
]

const emptySteps = () => [1, 2, 3, 4, 5].map(() => ({ state: 'waiting', status: 'Waiting...' }))

function formatDate(isoString) {
  try {
    const date = new Date(isoString)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return isoString
  }
}

export default function App() {
  // ---- Theme ----
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      return 'dark'
    }
    return 'light'
  })

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark')
    } else {
      document.documentElement.removeAttribute('data-theme')
    }
    localStorage.setItem('theme', theme)
  }, [theme])

  // ---- Navigation ----
  const [section, setSection] = useState('input') // input | loading | result | history | error

  // ---- Input section ----
  const [productIdea, setProductIdea] = useState('')
  const [ideaBorderError, setIdeaBorderError] = useState(false)
  const [generating, setGenerating] = useState(false)
  const textareaRef = useRef(null)

  // ---- Loading section ----
  const [loadingIdeaPreview, setLoadingIdeaPreview] = useState('')
  const [loadingStatus, setLoadingStatus] = useState('Initializing the multi-agent pipeline...')
  const [steps, setSteps] = useState(emptySteps())
  const timersRef = useRef([])
  const pollIntervalRef = useRef(null)
  const currentJobIdRef = useRef(null)

  // ---- Result section ----
  const [currentReportId, setCurrentReportId] = useState(null)
  const [currentReportText, setCurrentReportText] = useState('')
  const [resultIdea, setResultIdea] = useState('')
  const [resultDate, setResultDate] = useState('')
  const [copyBtnText, setCopyBtnText] = useState('Copy to Clipboard')

  // ---- History section ----
  const [historyReports, setHistoryReports] = useState(null) // null = not loaded yet
  const [historyError, setHistoryError] = useState(false)

  // ---- Error section ----
  const [errorMessage, setErrorMessage] = useState('An unexpected error occurred while running the AI agents.')

  // ---- Toast ----
  const [toast, setToast] = useState({ show: false, message: '' })
  const toastTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout)
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  function showToast(message) {
    setToast({ show: true, message })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast((t) => ({ ...t, show: false })), 3000)
  }

  function goToSection(name) {
    setSection(name)
    if (name === 'history') loadHistory()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // ============================================
  // Generation flow
  // ============================================
  function clearTimers() {
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current)
      pollIntervalRef.current = null
    }
  }

  function activateStep(index, statusText) {
    if (index > 5) return
    setSteps((prev) => {
      const next = [...prev]
      next[index - 1] = { ...next[index - 1], state: 'active', status: statusText }
      return next
    })
    setLoadingStatus(LOADING_DESCRIPTIONS[index - 1] || 'Processing...')
  }

  function completeStep(index) {
    if (index > 5) return
    setSteps((prev) => {
      const next = [...prev]
      next[index - 1] = { ...next[index - 1], state: 'completed', status: 'Complete ✓' }
      return next
    })
  }

  function completeAllSteps() {
    setSteps(() => [1, 2, 3, 4, 5].map(() => ({ state: 'completed', status: 'Complete ✓' })))
  }

  function simulateAgentProgress() {
    activateStep(1, LOADING_STATUSES[0])
    const delays = [45000, 90000, 135000, 180000] // 45s apart, matches multi-minute pipeline
    delays.forEach((delay, i) => {
      const id = setTimeout(() => {
        completeStep(i + 1)
        activateStep(i + 2, LOADING_STATUSES[i + 1])
      }, delay)
      timersRef.current.push(id)
    })
  }

  function showLoadingState(idea) {
    setLoadingIdeaPreview(idea.length > 200 ? idea.substring(0, 200) + '...' : idea)
    setSteps(emptySteps())
    setLoadingStatus('Initializing the multi-agent pipeline...')
    goToSection('loading')
    simulateAgentProgress()
  }

  function startPolling() {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    pollIntervalRef.current = setInterval(async () => {
      try {
        const jobId = currentJobIdRef.current
        if (!jobId) return
        const data = await getStatus(jobId)
        if (!data) return

        if (data.status === 'completed') {
          clearInterval(pollIntervalRef.current)
          pollIntervalRef.current = null
          completeAllSteps()
          setCurrentReportId(jobId)
          setCurrentReportText(data.report)
          showResult(data.product_idea, data.report)
        } else if (data.status === 'failed') {
          clearInterval(pollIntervalRef.current)
          pollIntervalRef.current = null
          showError(data.error || 'The AI pipeline encountered an error.')
        }
        // otherwise still running — keep polling
      } catch {
        // network hiccup — keep polling
      }
    }, 5000)
  }

  async function startGeneration() {
    const idea = productIdea.trim()
    if (!idea) {
      textareaRef.current?.focus()
      setIdeaBorderError(true)
      setTimeout(() => setIdeaBorderError(false), 2000)
      return
    }

    setGenerating(true)
    try {
      const data = await startRun(idea)
      if (data.status === 'started') {
        currentJobIdRef.current = data.job_id
        showLoadingState(idea)
        startPolling()
      } else {
        showError(data.message || 'Failed to start the pipeline.')
      }
    } catch {
      showError('Could not connect to the server. Please ensure the FastAPI backend is running.')
    } finally {
      setGenerating(false)
    }
  }

  function showResult(idea, reportMarkdown) {
    setResultIdea(idea)
    setResultDate(
      new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    )
    setCurrentReportText(reportMarkdown)
    goToSection('result')
  }

  function newReport() {
    clearTimers()
    currentJobIdRef.current = null
    setCurrentReportId(null)
    setCurrentReportText('')
    setProductIdea('')
    goToSection('input')
  }

  // ============================================
  // Copy & Download
  // ============================================
  async function copyReport() {
    try {
      await navigator.clipboard.writeText(currentReportText)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = currentReportText
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    setCopyBtnText('Copied!')
    showToast('Report copied to clipboard!')
    setTimeout(() => setCopyBtnText('Copy to Clipboard'), 2000)
  }

  function downloadReport() {
    if (currentReportId) {
      window.open(downloadReportUrl(currentReportId), '_blank')
    } else {
      const blob = new Blob([currentReportText], { type: 'text/markdown' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'market_research_report.md'
      a.click()
      URL.revokeObjectURL(url)
    }
  }

  function downloadReportPdf() {
    if (currentReportId) window.print()
  }

  // ============================================
  // History
  // ============================================
  async function loadHistory() {
    setHistoryError(false)
    try {
      const data = await getHistory()
      setHistoryReports(data?.reports || [])
    } catch {
      setHistoryError(true)
    }
  }

  async function loadReport(reportId) {
    try {
      const data = await getReport(reportId)
      if (data.status === 'success') {
        setCurrentReportId(reportId)
        setCurrentReportText(data.report.report)
        showResult(data.report.product_idea, data.report.report)
      } else {
        showToast('Report not found.')
      }
    } catch {
      showToast('Error loading report.')
    }
  }

  function showError(message) {
    clearTimers()
    setErrorMessage(message)
    goToSection('error')
  }

  // ============================================
  // Rendered markdown for the report
  // ============================================
  let reportHtml = ''
  try {
    reportHtml = marked.parse(currentReportText || '')
  } catch {
    reportHtml = `<pre style="white-space: pre-wrap;"></pre>`
  }

  return (
    <>
      <button className="theme-toggle" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        title="Toggle dark mode" aria-label="Toggle dark mode">
        <SunIcon />
        <MoonIcon />
      </button>

      <div className="bg-gradient"></div>
      <div className="bg-grid"></div>

      <div className="app-container">
        <header className="app-header">
          <div className="logo">
            <div className="logo-icon"><LogoIcon /></div>
            <span className="logo-text">MarketAI</span>
          </div>
          <nav className="nav-links">
            <button className={`nav-btn ${section === 'input' || section === 'loading' || section === 'result' ? 'active' : ''}`}
              onClick={() => goToSection('input')}>
              <HomeIcon /> Home
            </button>
            <button className={`nav-btn ${section === 'history' ? 'active' : ''}`} onClick={() => goToSection('history')}>
              <HistoryIcon /> History
            </button>
          </nav>
        </header>

        {/* ==================== INPUT SECTION ==================== */}
        <section className={`section ${section === 'input' ? '' : 'hidden'}`}>
          <div className="hero">
            <div className="hero-badge">
              <span className="badge-dot"></span>
              Powered by 5 AI Agents
            </div>
            <h1 className="hero-title">AI Market Research<br /><span className="gradient-text">Generator</span></h1>
            <p className="hero-subtitle">
              Transform any product idea into a comprehensive market research report with competitive analysis,
              customer insights, and business strategy — powered by a multi-agent AI pipeline.
            </p>
          </div>

          <div className="input-card">
            <div className="card-inner">
              <label htmlFor="productIdea" className="input-label">
                <PenIcon /> Describe your product idea
              </label>
              <textarea
                id="productIdea"
                ref={textareaRef}
                className="idea-input"
                placeholder="e.g., An AI-powered event management platform that simplifies event creation, registration, and payments in one place..."
                rows={5}
                value={productIdea}
                style={ideaBorderError ? { borderColor: '#ef4444' } : undefined}
                onChange={(e) => setProductIdea(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    startGeneration()
                  }
                }}
              />
              <div className="input-footer">
                <span className="char-count">{productIdea.length} character{productIdea.length !== 1 ? 's' : ''}</span>
                <button className="btn-primary" disabled={generating} onClick={startGeneration}>
                  {generating ? (<><SpinIcon /> Starting...</>) : (<><GenerateIcon /> Generate Report</>)}
                </button>
              </div>
            </div>
          </div>

          <div className="agents-showcase">
            <h2 className="section-title">The AI Pipeline</h2>
            <div className="agents-grid">
              {AGENT_META.map((agent, i) => {
                const Icon = agentIcons[i + 1]
                return (
                  <div className="agent-card" style={{ '--delay': i }} key={agent.name}>
                    <div className="agent-number">{String(i + 1).padStart(2, '0')}</div>
                    <div className={`agent-icon agent-icon-${i + 1}`}><Icon /></div>
                    <h3>{agent.name}</h3>
                    <p>{agent.blurb}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* ==================== LOADING SECTION ==================== */}
        <section className={`section ${section === 'loading' ? '' : 'hidden'}`}>
          <div className="loading-container">
            <div className="loading-visual">
              <div className="loading-ring">
                <div className="ring-segment ring-1"></div>
                <div className="ring-segment ring-2"></div>
                <div className="ring-segment ring-3"></div>
              </div>
              <div className="loading-core"><LoadingLogoIcon /></div>
            </div>

            <h2 className="loading-title">Running AI Agents</h2>
            <p className="loading-subtitle">{loadingStatus}</p>

            <div className="product-idea-preview">{loadingIdeaPreview}</div>

            <div className="agent-progress">
              {AGENT_META.map((agent, i) => (
                <div className={`progress-step ${steps[i].state !== 'waiting' ? steps[i].state : ''}`} key={agent.name}>
                  <div className="step-indicator"><div className="step-dot"></div></div>
                  <div className="step-info">
                    <span className="step-name">{agent.name}</span>
                    <span className="step-status">{steps[i].status}</span>
                  </div>
                </div>
              ))}
            </div>

            <p className="loading-note">This may take several minutes as each agent performs deep research and analysis.</p>
          </div>
        </section>

        {/* ==================== RESULT SECTION ==================== */}
        <section className={`section ${section === 'result' ? '' : 'hidden'}`}>
          <div className="result-header">
            <div className="result-meta">
              <span className="result-badge"><CheckIcon /> Report Generated</span>
              <span className="result-date">{resultDate}</span>
            </div>
            <h2 className="result-title">Market Research Report</h2>
            <div className="result-idea">{resultIdea}</div>

            <div className="result-actions">
              <button className="btn-secondary" onClick={copyReport}>
                <CopyIcon /> <span>{copyBtnText}</span>
              </button>
              <button className="btn-secondary" onClick={downloadReport}>
                <DownloadIcon /> Download .md
              </button>
              <button className="btn-secondary" onClick={downloadReportPdf}>
                <DownloadIcon /> Download .pdf
              </button>
              <button className="btn-primary" onClick={newReport}>
                <PlusIcon /> New Report
              </button>
            </div>
          </div>

          <div className="report-content" dangerouslySetInnerHTML={{ __html: reportHtml }}></div>
        </section>

        {/* ==================== HISTORY SECTION ==================== */}
        <section className={`section ${section === 'history' ? '' : 'hidden'}`}>
          <div className="history-header">
            <h2 className="section-title">Past Reports</h2>
            <p className="section-subtitle">Browse your previously generated market research reports</p>
          </div>
          <div className="history-list">
            {historyError ? (
              <div className="empty-state"><p>Could not load history. Please try again.</p></div>
            ) : !historyReports ? (
              <div className="empty-state"><p>Loading…</p></div>
            ) : historyReports.length === 0 ? (
              <div className="empty-state">
                <ClockIcon />
                <p>No reports generated yet. Create your first one!</p>
                <button className="btn-primary" onClick={() => goToSection('input')}>Get Started</button>
              </div>
            ) : (
              historyReports.map((report) => (
                <div className="history-item" key={report.id} onClick={() => loadReport(report.id)}>
                  <div className="history-item-info">
                    <div className="history-item-idea">{report.product_idea}</div>
                    <div className="history-item-date">{formatDate(report.created_at)}</div>
                  </div>
                  <div className="history-item-arrow"><ArrowRightIcon /></div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* ==================== ERROR SECTION ==================== */}
        <section className={`section ${section === 'error' ? '' : 'hidden'}`}>
          <div className="error-container">
            <div className="error-icon"><ErrorIcon /></div>
            <h2>Something went wrong</h2>
            <p className="error-message">{errorMessage}</p>
            <button className="btn-primary" onClick={() => goToSection('input')}>Try Again</button>
          </div>
        </section>

        <footer className="app-footer">
          <p>Built with <span className="heart">♥</span> using FastAPI, React &amp; CrewAI</p>
        </footer>
      </div>

      <div className={`toast ${toast.show ? 'show' : ''}`}>
        <span>{toast.message}</span>
      </div>
    </>
  )
}
