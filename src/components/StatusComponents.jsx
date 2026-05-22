import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Plus, ChevronLeft, ChevronRight, Trash2, Eye } from 'lucide-react'
import { API_URL } from '../lib/api'

const BG_COLORS = [
  '#1a1a2e', '#16213e', '#0f3460', '#533483',
  '#2d6a4f', '#1b4332', '#6b2737', '#3d405b',
  '#264653', '#2a9d8f', '#e76f51', '#f4a261',
]

const DEFAULT_TEXT_BG = '#1a1a2e'
const MAX_STATUS_MEDIA_BYTES = 10 * 1024 * 1024

function absoluteUrl(url) {
  if (!url) return ''
  if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) return url
  return `${API_URL}${url}`
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function timeAgo(date) {
  const diff = Date.now() - new Date(date).getTime()
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  if (h > 0) return `${h}h ago`
  if (m > 0) return `${m}m ago`
  return 'Just now'
}

function timeLeft(expiresAt) {
  const diff = new Date(expiresAt).getTime() - Date.now()
  if (diff <= 0) return 'Expired'
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  return h > 0 ? `${h}h left` : `${m}m left`
}

function dedupeViewers(viewers) {
  const map = new Map()
  for (const viewer of viewers || []) {
    if (!viewer) continue
    const id = String(viewer.id || viewer._id || '').trim()
    if (!id || id === 'undefined' || id === 'null') continue
    if (!map.has(id)) {
      map.set(id, {
        id,
        username: viewer.username || 'Unknown user',
      })
    }
  }
  return Array.from(map.values())
}

function findStatusLocation(groups, statusId) {
  if (!statusId) return null
  for (let gi = 0; gi < groups.length; gi++) {
    const si = groups[gi].statuses.findIndex((s) => s.id === statusId)
    if (si >= 0) return { groupIdx: gi, statusIdx: si }
  }
  return null
}

export function StatusRing({ hasUnviewed, hasAny, children, onClick }) {
  if (!hasAny) return children
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative rounded-2xl p-0.5 cursor-pointer transition-all hover:scale-105 ${
        hasUnviewed
          ? 'bg-gradient-to-br from-[var(--accent)] via-purple-500 to-pink-500 shadow-[0_0_12px_var(--accent-glow)]'
          : 'bg-gradient-to-br from-gray-500 to-gray-600'
      }`}
    >
      {children}
    </button>
  )
}

export function StatusViewer({ groups, myId, onClose, onView, onDelete, initialGroup = 0 }) {
  const [groupIdx, setGroupIdx] = useState(initialGroup)
  const [statusIdx, setStatusIdx] = useState(0)
  const [progress, setProgress] = useState(0)
  const [mediaError, setMediaError] = useState(false)
  const [mediaLoading, setMediaLoading] = useState(false)
  const timerRef = useRef(null)
  const viewedRef = useRef(new Set())
  const activeStatusIdRef = useRef(null)
  const lastGroupsRef = useRef(groups)
  const DURATION = 5000

  const safeGroupIdx = groups.length ? Math.min(Math.max(groupIdx, 0), groups.length - 1) : 0
  const group = groups[safeGroupIdx]
  const safeStatusIdx = group?.statuses?.length
    ? Math.min(Math.max(statusIdx, 0), group.statuses.length - 1)
    : 0
  const status = group?.statuses?.[safeStatusIdx]
  const isOwn = group?.userId === myId
  const viewers = dedupeViewers(status?.viewers)

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const advance = useCallback(() => {
    const g = groups[safeGroupIdx]
    if (!g?.statuses?.length) {
      onClose()
      return
    }
    if (safeStatusIdx < g.statuses.length - 1) {
      setStatusIdx((i) => i + 1)
      setProgress(0)
      setMediaError(false)
      return
    }
    if (safeGroupIdx < groups.length - 1) {
      setGroupIdx((gi) => gi + 1)
      setStatusIdx(0)
      setProgress(0)
      setMediaError(false)
      return
    }
    onClose()
  }, [safeGroupIdx, safeStatusIdx, groups, onClose])

  useEffect(() => {
    if (!groups.length) {
      onClose()
      return
    }

    const groupsChanged = lastGroupsRef.current !== groups
    lastGroupsRef.current = groups

    if (groupsChanged && activeStatusIdRef.current) {
      const trackedId = activeStatusIdRef.current
      const loc = findStatusLocation(groups, trackedId)
      if (!loc) {
        onClose()
        return
      }
      if (loc.groupIdx !== groupIdx) setGroupIdx(loc.groupIdx)
      if (loc.statusIdx !== statusIdx) setStatusIdx(loc.statusIdx)
      return
    }
    if (groupIdx >= groups.length) {
      setGroupIdx(Math.max(groups.length - 1, 0))
      setStatusIdx(0)
      return
    }
    if (statusIdx >= (groups[groupIdx]?.statuses?.length || 0)) {
      setStatusIdx(Math.max((groups[groupIdx]?.statuses?.length || 1) - 1, 0))
    }
  }, [groups, groupIdx, statusIdx, onClose])

  useEffect(() => {
    if (status?.id) activeStatusIdRef.current = status.id
  }, [status?.id])

  useEffect(() => {
    clearTimer()
    if (!status?.id) return

    setMediaError(false)
    setMediaLoading(status.type !== 'text')
    setProgress(0)

    if (!viewedRef.current.has(status.id)) {
      viewedRef.current.add(status.id)
      onView?.(status.id)
    }

    const start = Date.now()
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min((elapsed / DURATION) * 100, 100)
      setProgress(pct)
      if (pct >= 100) {
        clearTimer()
        advance()
      }
    }, 50)

    return clearTimer
  }, [status?.id, clearTimer, advance, onView])

  useEffect(() => () => clearTimer(), [clearTimer])

  useEffect(() => {
    if (status?.type !== 'image' || !status.content) return

    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (!cancelled) setMediaLoading(false)
    }
    image.onerror = () => {
      if (!cancelled) {
        setMediaLoading(false)
        setMediaError(true)
      }
    }
    image.src = absoluteUrl(status.content)

    return () => {
      cancelled = true
    }
  }, [status?.id, status?.type, status?.content])

  if (!groups.length || !group || !status) return null

  const textBg = status.type === 'text' ? (status.bgColor || DEFAULT_TEXT_BG) : '#000'
  const hasContent = status.type === 'text'
    ? Boolean(status.content?.trim())
    : Boolean(status.content)

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-sm h-[85vh] max-h-[700px] rounded-3xl overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="absolute top-0 left-0 right-0 z-20 flex gap-1 p-3">
          {group.statuses.map((s, i) => (
            <div key={s.id} className="flex-1 h-0.5 bg-white/30 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-none"
                style={{ width: i < safeStatusIdx ? '100%' : i === safeStatusIdx ? `${progress}%` : '0%' }}
              />
            </div>
          ))}
        </div>

        <div className="absolute top-6 left-0 right-0 z-20 flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center text-white font-bold text-sm">
              {group.username.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="text-white font-semibold text-sm">{group.username}</div>
              <div className="text-white/60 text-xs">{timeAgo(status.createdAt)} · {timeLeft(status.expiresAt)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isOwn && (
              <div className="flex items-center gap-1 text-white/70 text-xs">
                <Eye className="w-3.5 h-3.5" />
                <span>{viewers.length}</span>
              </div>
            )}
            {isOwn && (
              <button
                type="button"
                onClick={() => onDelete?.(status.id)}
                className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center text-red-400 hover:bg-red-500/40 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="w-full h-full flex items-center justify-center" style={{ background: textBg }}>
          {!hasContent || mediaError ? (
            <div className="px-8 text-center text-white/70">
              <p className="text-sm font-medium">
                {!hasContent ? 'This status is no longer available' : 'Could not load this status'}
              </p>
            </div>
          ) : status.type === 'text' ? (
            <div className="px-8 text-center">
              <p className="text-white text-2xl font-bold leading-relaxed">{status.content}</p>
            </div>
          ) : status.type === 'image' ? (
            <img
              src={absoluteUrl(status.content)}
              alt=""
              className="w-full h-full object-contain"
              ref={(node) => {
                if (node?.complete && node.naturalWidth > 0) setMediaLoading(false)
              }}
              onLoad={() => setMediaLoading(false)}
              onError={() => {
                setMediaLoading(false)
                setMediaError(true)
              }}
            />
          ) : status.type === 'video' ? (
            <video
              src={absoluteUrl(status.content)}
              autoPlay
              muted
              playsInline
              loop
              className="w-full h-full object-contain"
              onLoadedData={() => setMediaLoading(false)}
              onCanPlay={() => setMediaLoading(false)}
              onError={() => {
                setMediaLoading(false)
                setMediaError(true)
              }}
            />
          ) : null}
          {mediaLoading && !mediaError && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-white/70 text-sm font-medium">
              Loading status...
            </div>
          )}
        </div>

        {status.caption && !mediaError && (
          <div className={`absolute left-0 right-0 z-20 px-6 py-4 bg-gradient-to-t from-black/80 to-transparent ${isOwn ? 'bottom-24' : 'bottom-0'}`}>
            <p className="text-white text-sm font-medium">{status.caption}</p>
          </div>
        )}

        {isOwn && (
          <div className="absolute left-4 right-4 bottom-4 z-30 rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 px-4 py-3 text-white">
            <div className="flex items-center justify-between gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                Seen by
              </span>
              <span>{viewers.length}</span>
            </div>
            <div className="mt-2 max-h-20 overflow-y-auto text-xs text-white/75">
              {viewers.length > 0 ? (
                viewers.map((viewer) => (
                  <div key={viewer.id} className="py-0.5 truncate">
                    {viewer.username}
                  </div>
                ))
              ) : (
                <div className="py-0.5 italic">No views yet</div>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          className="absolute left-0 top-0 bottom-0 w-1/3 z-10"
          onClick={() => {
            clearTimer()
            if (safeStatusIdx > 0) {
              setStatusIdx((i) => i - 1)
              setProgress(0)
              setMediaError(false)
            } else if (safeGroupIdx > 0) {
              setGroupIdx((g) => g - 1)
              setStatusIdx(0)
              setProgress(0)
              setMediaError(false)
            }
          }}
        />
        <button
          type="button"
          className="absolute right-0 top-0 bottom-0 w-1/3 z-10"
          onClick={() => {
            clearTimer()
            advance()
          }}
        />

        {safeGroupIdx > 0 && (
          <button
            type="button"
            onClick={() => {
              clearTimer()
              setGroupIdx((g) => g - 1)
              setStatusIdx(0)
              setProgress(0)
              setMediaError(false)
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/40 flex items-center justify-center text-white hover:bg-black/60 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        {safeGroupIdx < groups.length - 1 && (
          <button
            type="button"
            onClick={() => {
              clearTimer()
              setGroupIdx((g) => g + 1)
              setStatusIdx(0)
              setProgress(0)
              setMediaError(false)
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/40 flex items-center justify-center text-white hover:bg-black/60 transition-all"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  )
}

export function StatusCreator({ onClose, onPost, api }) {
  const [type, setType] = useState('text')
  const [text, setText] = useState('')
  const [caption, setCaption] = useState('')
  const [bgColor, setBgColor] = useState(BG_COLORS[0])
  const [fileUrl, setFileUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const fileRef = useRef(null)

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > MAX_STATUS_MEDIA_BYTES) {
      setUploadError('Status media must be 10MB or smaller.')
      e.target.value = ''
      return
    }
    setUploading(true)
    setUploadError('')
    try {
      const dataUrl = await readFileAsDataUrl(file)
      setFileUrl(dataUrl)
      setType(file.type.startsWith('video/') ? 'video' : 'image')
    } catch {
      setUploadError('Could not prepare this status file.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handlePost() {
    const content = type === 'text' ? text.trim() : fileUrl
    if (!content) return
    await onPost({ type, content, caption: caption.trim(), bgColor })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-[var(--border)] bg-[var(--bg-elevated)]" onClick={e => e.stopPropagation()}>
        <div className="h-64 flex items-center justify-center relative" style={{ background: type === 'text' ? bgColor : '#111' }}>
          {type === 'text' && (
            <p className="text-white text-xl font-bold px-8 text-center">{text || 'Your status text...'}</p>
          )}
          {type === 'image' && fileUrl && (
            <img src={absoluteUrl(fileUrl)} alt="" className="w-full h-full object-contain" />
          )}
          {type === 'video' && fileUrl && (
            <video src={absoluteUrl(fileUrl)} muted loop autoPlay playsInline className="w-full h-full object-contain" />
          )}
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          <button type="button" onClick={onClose} className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/40 flex items-center justify-center text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            {['text', 'image', 'video'].map(t => (
              <button key={t} type="button" onClick={() => setType(t)}
                className={`flex-1 py-2 rounded-2xl text-xs font-semibold capitalize transition-all ${type === t ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>
                {t}
              </button>
            ))}
          </div>

          {type === 'text' ? (
            <>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="What's on your mind?"
                maxLength={200}
                rows={3}
                className="w-full bg-[var(--input-bg)] rounded-2xl px-4 py-3 text-sm font-medium border border-[var(--border)] focus:border-[var(--accent)] outline-none resize-none transition-all"
              />
              <div className="flex flex-wrap gap-2">
                {BG_COLORS.map(c => (
                  <button key={c} type="button" onClick={() => setBgColor(c)}
                    className={`w-7 h-7 rounded-xl transition-all ${bgColor === c ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-elevated)] scale-110' : 'hover:scale-105'}`}
                    style={{ background: c }} />
                ))}
              </div>
            </>
          ) : (
            <>
              <button type="button" onClick={() => fileRef.current?.click()}
                className="w-full h-12 rounded-2xl border-2 border-dashed border-[var(--border)] flex items-center justify-center gap-2 text-sm font-medium text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all cursor-pointer">
                <Plus className="w-4 h-4" />
                {fileUrl ? 'Change file' : `Upload ${type}`}
              </button>
              <input ref={fileRef} type="file" accept={type === 'image' ? 'image/*' : 'video/*'} className="hidden" onChange={handleFileChange} />
              {uploadError && <p className="text-xs font-semibold text-red-400 px-1">{uploadError}</p>}
              <input value={caption} onChange={e => setCaption(e.target.value)} placeholder="Add a caption..."
                className="w-full h-11 bg-[var(--input-bg)] rounded-2xl px-4 text-sm font-medium border border-[var(--border)] focus:border-[var(--accent)] outline-none transition-all" />
            </>
          )}

          <button type="button" onClick={handlePost}
            disabled={type === 'text' ? !text.trim() : !fileUrl}
            className="w-full h-12 rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm shadow-lg hover:bg-[var(--accent-hover)] active:scale-95 transition-all disabled:opacity-30 cursor-pointer">
            Post status
          </button>
        </div>
      </div>
    </div>
  )
}
