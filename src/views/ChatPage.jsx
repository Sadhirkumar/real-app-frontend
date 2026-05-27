import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { API_URL, createApi } from '../lib/api'
import { createSocket } from '../lib/socket'
import { useAuth } from '../state/auth'
import { Modal } from '../components/Modal'
import { StatusViewer, StatusCreator } from '../components/StatusComponents'
import { CallModal, IncomingCallBanner } from '../components/CallModal'
import {
  Send,
  Paperclip,
  Smile,
  MoreVertical,
  X,
  Reply,
  Forward,
  Pin,
  Star,
  Edit3,
  Trash2,
  Plus,
  Search,
  Settings,
  LogOut,
  Moon,
  Sun,
  MessageSquare,
  Menu,
  Users,
  BarChart2,
  Check,
  CheckCheck,
  Hash,
  AtSign,
  Info,
  Phone,
  Video,
  Camera
} from 'lucide-react'

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function conversationTitle(conv, meId) {
  if (conv?.type === 'group') return conv.name || 'Group'
  const other = conv?.members?.find((m) => m.id !== meId)
  return other?.username || 'Direct message'
}

function conversationAvatar(conv, meId, avatarByUserId = {}) {
  if (!conv) return null
  if (conv.type === 'group') return conv.avatar || null
  const other = conv.members?.find((m) => m.id !== meId)
  return other?.avatar || (other?.id ? avatarByUserId[other.id] : null) || null
}

function avatarClass(str) {
  let h = 0
  for (let i = 0; i < (str?.length || 0); i++) h = str.charCodeAt(i) + ((h << 5) - h)
  return `avatar-${Math.abs(h) % 8}`
}

function avatarInitials(name) {
  return (name || '?').slice(0, 2).toUpperCase()
}

function formatTime(date) {
  if (!date) return ''
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDate(date) {
  if (!date) return ''
  const d = new Date(date)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

function highlightMentions(text) {
  if (!text) return ''
  const parts = text.split(/(@\w+)/g)
  return parts.map((p, i) =>
    p.startsWith('@') && p.length > 1
      ? <span key={i} className="mention-highlight">{p}</span>
      : p
  )
}

function highlightSearch(text, query) {
  if (!query || !text) return text
  const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'))
  return parts.map((p, i) =>
    p.toLowerCase() === query.toLowerCase()
      ? <mark key={i} className="search-highlight">{p}</mark>
      : p
  )
}

const EMOJI_CATEGORIES = {
  'Smileys': ['\u{1F600}', '\u{1F601}', '\u{1F602}', '\u{1F923}', '\u{1F60A}', '\u{1F60D}', '\u{1F618}', '\u{1F60E}', '\u{1F970}', '\u{1F60F}', '\u{1F622}', '\u{1F62D}', '\u{1F621}', '\u{1F92F}', '\u{1F631}', '\u{1F973}', '\u{1F929}', '\u{1F634}', '\u{1F914}', '\u{1F610}'],
  'Gestures': ['\u{1F44D}', '\u{1F44E}', '\u{1F44F}', '\u{1F64C}', '\u{1F91D}', '\u{1F64F}', '\u{1F4AA}', '\u{1FAF6}', '\u{270C}\u{FE0F}', '\u{1F91E}', '\u{1F440}', '\u{1F4AF}', '\u{1F525}', '\u{2728}', '\u{1F389}', '\u{1F38A}', '\u{1F480}', '\u{1F47B}', '\u{1F916}', '\u{1F47E}'],
  'Hearts': ['\u{2764}\u{FE0F}', '\u{1F9E1}', '\u{1F49B}', '\u{1F49A}', '\u{1F499}', '\u{1F49C}', '\u{1F5A4}', '\u{1F90D}', '\u{1F497}', '\u{1F493}', '\u{1F49E}', '\u{1F495}', '\u{1F494}', '\u{2763}\u{FE0F}', '\u{1F496}', '\u{1F49D}', '\u{2665}\u{FE0F}', '\u{2764}\u{FE0F}\u{200D}\u{1F525}', '\u{1F49F}', '\u{1FAF0}'],
  'Food': ['\u{1F355}', '\u{1F354}', '\u{1F32E}', '\u{1F363}', '\u{1F35C}', '\u{1F369}', '\u{1F370}', '\u{1F382}', '\u{1F37A}', '\u{1F379}', '\u{1F942}', '\u{2615}', '\u{1F9CB}', '\u{1F964}', '\u{1F36B}', '\u{1F36D}', '\u{1F353}', '\u{1F349}', '\u{1F347}', '\u{1F951}'],
  'Travel': ['\u{1F30D}', '\u{1F308}', '\u{2B50}', '\u{1F31F}', '\u{1F4AB}', '\u{1F319}', '\u{2600}\u{FE0F}', '\u{1F324}', '\u{1F30A}', '\u{1F3D4}\u{FE0F}', '\u{1F334}', '\u{1F338}', '\u{1F33A}', '\u{1F33B}', '\u{1F340}', '\u{1F335}', '\u{1F98B}', '\u{1F431}', '\u{1F436}', '\u{1F98A}'],
}
const QUICK_REACTIONS = ['\u{1F44D}', '\u{2764}\u{FE0F}', '\u{1F602}', '\u{1F62E}', '\u{1F622}', '\u{1F64F}', '\u{1F525}', '\u{1F4AF}', '\u{2728}', '\u{1F389}']

const WALLPAPERS = ['none', 'dots', 'grid']
const STATUS_OPTIONS = [
  { icon: <div className="w-2.5 h-2.5 rounded-full bg-cyan-400" />, label: 'Available', color: 'var(--online)' },
  { icon: <div className="w-2.5 h-2.5 rounded-full bg-red-500" />, label: 'Busy', color: '#ef4444' },
  { icon: <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />, label: 'Away', color: 'var(--away)' },
  { icon: <X className="w-3 h-3 text-red-500" />, label: 'Do not disturb', color: '#ef4444' },
  { icon: <div className="w-2.5 h-2.5 rounded-full bg-gray-500 border border-white/20" />, label: 'Invisible', color: 'var(--offline)' },
]

function resolveStatusOption(stored) {
  const savedLabel = typeof stored === 'string' ? stored : stored?.label
  return STATUS_OPTIONS.find((opt) => opt.label === savedLabel) || STATUS_OPTIONS[0]
}

function resetForwardedPollVotes(text) {
  const pMatch = text?.match(/^\[POLL\]([\s\S]*?)\[\/POLL\]$/)
  if (!pMatch) return text

  try {
    const pollData = JSON.parse(pMatch[1])
    if (!Array.isArray(pollData.options)) return text
    const resetPollData = {
      ...pollData,
      _forwardReset: true,
      options: pollData.options.map(opt => ({ ...opt, votes: [] })),
    }
    return `[POLL]${JSON.stringify(resetPollData)}[/POLL]`
  } catch {
    return text
  }
}

// â”€â”€â”€ Sub-components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function avatarImageUrl(src) {
  if (!src) return ''
  if (src.startsWith('http') || src.startsWith('data:')) return src
  return `${API_URL}${src}`
}

function AvatarShell({ onClick, className, children }) {
  if (!onClick) return <div className={className}>{children}</div>
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick(e)
        }
      }}
      className={className}
    >
      {children}
    </div>
  )
}

function Avatar({ name, src, size = 'md', online = null, hasStatus = false, hasUnviewedStatus = false, onClick }) {
  const cls = avatarClass(name)
  const sizeMap = { 
    sm: 'w-7 h-7 text-[10px]', 
    md: 'w-10 h-10 text-xs', 
    lg: 'w-14 h-14 text-base' 
  }
  const dotMap = { sm: 'w-2 h-2', md: 'w-3 h-3', lg: 'w-4 h-4' }
  const ringPad = { sm: 'p-[2px]', md: 'p-[2.5px]', lg: 'p-[3px]' }

  const inner = (
    <div className="relative flex-shrink-0">
      <div className={`${cls} ${sizeMap[size]} rounded-2xl flex items-center justify-center font-bold text-white shadow-inner overflow-hidden`}>
        {src
          ? <img src={avatarImageUrl(src)} alt={name} className="w-full h-full object-cover pointer-events-none" />
          : avatarInitials(name)
        }
      </div>
      {online !== null && (
        <span className={`absolute -bottom-0.5 -right-0.5 ${dotMap[size]} rounded-full border-2 border-[var(--bg-surface)] pointer-events-none ${online ? 'bg-[var(--online)] shadow-[0_0_8px_var(--online)]' : 'bg-gray-500'}`} />
      )}
    </div>
  )

  if (hasStatus) {
    return (
      <AvatarShell
        onClick={onClick}
        className={`relative flex-shrink-0 rounded-[14px] ${ringPad[size]} cursor-pointer transition-transform hover:scale-105 ${
          hasUnviewedStatus
            ? 'bg-gradient-to-br from-[var(--accent)] via-purple-500 to-pink-500 shadow-[0_0_10px_var(--accent-glow)]'
            : 'bg-gradient-to-br from-gray-500 to-gray-600'
        }`}
      >
        {inner}
      </AvatarShell>
    )
  }

  if (onClick) {
    return (
      <AvatarShell onClick={onClick} className="relative flex-shrink-0 cursor-pointer hover:scale-105 transition-transform">
        {inner}
      </AvatarShell>
    )
  }

  return inner
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--bg-elevated)] rounded-full border border-[var(--border)]">
      {[0, 1, 2].map(i => (
        <div key={i} className="typing-dot w-1.5 h-1.5 rounded-full bg-[var(--accent)]" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </div>
  )
}

function Receipt({ receipt, seenByAll }) {
  if (!receipt) return null
  if (seenByAll) return <CheckCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
  if (receipt === 'âœ“âœ“') return <CheckCheck className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
  return <Check className="w-3.5 h-3.5 text-[var(--text-muted)]" />
}

function EmojiPicker({ onPick, onClose, pickerRef }) {
  const [cat, setCat] = useState(() => Object.keys(EMOJI_CATEGORIES)[0])
  return (
    <div ref={pickerRef} className="absolute bottom-16 left-0 z-50 w-80 rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden pop-in glass">
      <div className="flex border-b border-[var(--border)] overflow-x-auto p-1 bg-[var(--input-bg)]">
        {Object.keys(EMOJI_CATEGORIES).map(c => (
          <button key={c} type="button" onClick={() => setCat(c)}
            className={`flex-shrink-0 px-4 py-2 text-xs font-semibold transition-all rounded-xl ${cat === c ? 'bg-[var(--accent)] text-white shadow-lg' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}`}>
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-8 gap-1 p-3 max-h-56 overflow-y-auto">
        {EMOJI_CATEGORIES[cat].map(ch => (
          <button key={ch} type="button" onClick={() => { onPick(ch); onClose() }}
            className="h-9 w-9 rounded-xl hover:bg-white/10 text-xl flex items-center justify-center transition-all hover:scale-125 hover:rotate-6 cursor-pointer">
            {ch}
          </button>
        ))}
      </div>
    </div>
  )
}

function PollMessage({ poll, onVote, myId, members = [] }) {
  const total = poll.options.reduce((s, o) => s + (o.votes?.length || 0), 0)
  const myIdKey = String(myId || '')
  const myVote = poll.options.findIndex(o => (o.votes || []).map(String).includes(myIdKey))
  const isOldFormat = !onVote
  const memberNameById = new Map(members.map(m => [String(m.id), String(m.id) === myIdKey ? 'You' : m.username]))
  const voterNamesFor = (votes = []) => votes.map(id => memberNameById.get(String(id)) || 'Unknown user')
  return (
    <div className="space-y-3 min-w-[240px] p-1">
      <div className="font-bold text-sm flex items-center gap-2">
        <BarChart2 className="w-4 h-4 text-[var(--accent)]" />
        {poll.question}
      </div>
      {isOldFormat && (
        <div className="text-[10px] text-amber-400 font-semibold px-1">
          This poll was sent before the update. Send a new poll to enable voting.
        </div>
      )}
      <div className="space-y-2">
        {poll.options.map((opt, i) => {
          const pct = total ? Math.round(((opt.votes?.length || 0) / total) * 100) : 0
          const voted = myVote === i
          const voters = voterNamesFor(opt.votes)
          return (
            <button key={i} type="button"
              onClick={() => !isOldFormat && myIdKey && onVote(i)}
              disabled={isOldFormat}
              title={voted ? 'Your current answer' : myVote >= 0 ? 'Change your answer' : 'Vote'}
              className={`w-full text-left rounded-2xl overflow-hidden border transition-all relative ${voted ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--border)] hover:border-[var(--border-active)] hover:bg-white/5'} ${isOldFormat ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
              <div className="absolute inset-0 transition-all duration-700 ease-out"
                style={{ width: `${pct}%`, background: voted ? 'var(--accent-glow)' : 'rgba(255,255,255,0.05)' }} />
              <div className="relative px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-medium">
                <span className="truncate">{opt.text}</span>
                <span className={voted ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}>{pct}%</span>
              </div>
              {voters.length > 0 && (
                <div className="relative px-4 pb-2 -mt-1 text-[10px] font-semibold text-[var(--text-muted)] truncate">
                  {voters.join(', ')}
                </div>
              )}
            </button>
          )
        })}
      </div>
      <div className="text-[10px] text-[var(--text-muted)] font-bold uppercase tracking-wider pl-1">{total} total votes</div>
    </div>
  )
}

// â”€â”€â”€ Group Modal Content (isolated to prevent ChatPage re-render on typing) â”€â”€
function GroupModalContent({ contacts, contactsQuery, onSearchContacts, selected, setSelected, createGroupNow }) {
  const [localName, setLocalName] = useState('')

  return (
    <div className="space-y-6">
      <input
        value={localName}
        onChange={e => setLocalName(e.target.value)}
        placeholder="Enter group subject..."
        className="w-full h-14 bg-[var(--input-bg)] rounded-3xl px-6 text-base font-semibold border border-[var(--border)] focus:border-[var(--accent)] transition-all outline-none"
      />

      <div className="space-y-3">
        <div className="text-xs font-semibold tracking-wide text-[var(--accent)] pl-2">Select members</div>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-30" />
          <input
            value={contactsQuery}
            onChange={onSearchContacts}
            placeholder="Add users..."
            className="w-full h-11 bg-[var(--input-bg)] rounded-2xl pl-12 pr-4 text-sm font-medium border border-[var(--border)] focus:border-[var(--accent)] transition-all outline-none"
          />
        </div>
        <div className="max-h-[220px] overflow-y-auto pr-2 space-y-1 custom-scrollbar">
          {contacts.map(c => (
            <label key={c.id} className="w-full p-3 rounded-2xl flex items-center gap-4 hover:bg-[var(--bg-hover)] transition-all cursor-pointer">
              <input type="checkbox" checked={!!selected[c.id]} onChange={e => setSelected(s => ({ ...s, [c.id]: e.target.checked }))} className="w-4 h-4 rounded border-white/10" />
              <Avatar name={c.username} size="sm" />
              <span className="text-sm font-semibold">{c.username}</span>
            </label>
          ))}
        </div>
      </div>

      <button
        onClick={() => createGroupNow(localName)}
        className="w-full h-14 rounded-3xl bg-[var(--accent)] text-white font-semibold text-sm shadow-xl hover:bg-[var(--accent-hover)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
      >
        Create group
      </button>
      <p className="text-xs text-center text-[var(--text-muted)] px-2">
        After creating, open group info to set a group photo and view all members.
      </p>
    </div>
  )
}

function GroupCallPickerContent({ members, callType, presence, avatarByUserId, onCall }) {
  const label = callType === 'video' ? 'Video call' : 'Voice call'
  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--text-muted)] px-1">
        Choose a member for a direct {label.toLowerCase()} from this group.
      </p>
      <div className="max-h-[320px] overflow-y-auto pr-1 space-y-2 custom-scrollbar">
        {members.map((m) => {
          const online = presence[m.id]?.online
          const src = m.avatar || avatarByUserId[m.id]
          return (
            <div
              key={m.id}
              className="w-full p-3 rounded-2xl flex items-center gap-3 bg-[var(--input-bg)] border border-[var(--border)]"
            >
              <Avatar name={m.username} src={src} size="sm" online={online ?? null} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold truncate">{m.username}</div>
                <p className="text-xs text-[var(--text-muted)]">{online ? 'Online' : 'Offline'}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onCall(m, 'audio')}
                  className="w-10 h-10 rounded-2xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                  aria-label={`Voice call ${m.username}`}
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onCall(m, 'video')}
                  className="w-10 h-10 rounded-2xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                  aria-label={`Video call ${m.username}`}
                >
                  <Video className="w-4 h-4" />
                </button>
              </div>
            </div>
          )
        })}
        {!members.length && (
          <div className="text-center py-10 opacity-40 font-medium text-sm italic">No other members in this group</div>
        )}
      </div>
    </div>
  )
}

function GroupInfoModalContent({
  group,
  meId,
  presence,
  avatarByUserId,
  contacts,
  contactsQuery,
  onSearchContacts,
  groupPfpRef,
  onPickGroupPfp,
  onAvatarClick,
  onRenameGroup,
  onAddMember,
  onRemoveMember,
  onMakeAdmin,
  onRemoveAdmin,
  onCallMember,
}) {
  const title = group ? conversationTitle(group, meId) : ''
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState(title)
  const [savingName, setSavingName] = useState(false)

  useEffect(() => {
    setDraftName(title)
    setEditingName(false)
    setSavingName(false)
  }, [group?.id, title])

  if (!group) return null
  const photo = conversationAvatar(group, meId, avatarByUserId)
  const adminIds = group.adminIds?.length ? group.adminIds : group.members?.[0]?.id ? [group.members[0].id] : []
  const isAdmin = adminIds.includes(meId)
  const memberIds = new Set((group.members || []).map(m => m.id))
  const addableContacts = (contacts || []).filter(c => !memberIds.has(c.id))
  const members = [...(group.members || [])].sort((a, b) => {
    if (a.id === meId) return -1
    if (b.id === meId) return 1
    if (adminIds.includes(a.id) && !adminIds.includes(b.id)) return -1
    if (!adminIds.includes(a.id) && adminIds.includes(b.id)) return 1
    return (a.username || '').localeCompare(b.username || '')
  })
  const adminNames = members
    .filter(m => adminIds.includes(m.id))
    .map(m => m.id === meId ? 'You' : m.username)
    .join(', ')

  const saveGroupName = async () => {
    const nextName = draftName.trim()
    if (!nextName || nextName === title) {
      setDraftName(title)
      setEditingName(false)
      return
    }
    setSavingName(true)
    try {
      await onRenameGroup(nextName)
      setEditingName(false)
    } finally {
      setSavingName(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-3">
        <div className="relative group">
          <Avatar
            name={title}
            src={photo}
            size="lg"
            onClick={(e) => onAvatarClick(e, { src: photo, name: title })}
          />
          <button
            type="button"
            className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-[var(--accent)] border-2 border-[var(--bg-elevated)] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-lg"
            onClick={() => groupPfpRef.current?.click()}
            aria-label="Change group photo"
          >
            <Camera className="w-4 h-4 text-white" />
          </button>
        </div>
        <div className="w-full text-center">
          {isAdmin && editingName ? (
            <div className="mx-auto flex max-w-xs items-center gap-2">
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveGroupName()
                  if (e.key === 'Escape') {
                    setDraftName(title)
                    setEditingName(false)
                  }
                }}
                maxLength={64}
                autoFocus
                className="h-10 flex-1 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3 text-sm font-semibold outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={saveGroupName}
                disabled={savingName}
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--accent)] text-white disabled:opacity-50"
                aria-label="Save group name"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => { setDraftName(title); setEditingName(false) }}
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--bg-hover)]"
                aria-label="Cancel rename"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2">
              <div className="font-semibold text-base truncate">{title}</div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                  aria-label="Edit group name"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
          <p className="text-xs text-[var(--text-muted)] mt-1">{members.length} members</p>
          {isAdmin && <p className="text-xs text-[var(--accent)] mt-1 font-semibold">You are group admin</p>}
          {!isAdmin && adminNames && (
            <p className="text-xs text-[var(--text-muted)] mt-1">Admin: {adminNames}</p>
          )}
        </div>
        <input ref={groupPfpRef} type="file" accept="image/*" className="hidden" onChange={onPickGroupPfp} />
        <p className="text-xs text-center text-[var(--text-muted)]">Tap the camera icon to set a group profile photo</p>
      </div>

      {isAdmin && (
        <div className="space-y-3">
          <div className="text-xs font-semibold tracking-wide text-[var(--accent)] pl-2">Add members</div>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-30" />
            <input
              value={contactsQuery}
              onChange={onSearchContacts}
              placeholder="Search users to add..."
              className="w-full h-12 bg-[var(--input-bg)] rounded-2xl pl-12 pr-4 text-sm font-bold border border-[var(--border)] focus:border-[var(--accent)] transition-all outline-none"
            />
          </div>
          {contactsQuery.trim() && (
            <div className="max-h-[150px] overflow-y-auto pr-1 space-y-1 custom-scrollbar">
              {addableContacts.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onAddMember(c.id)}
                  className="w-full p-3 rounded-2xl flex items-center gap-3 hover:bg-[var(--bg-hover)] transition-all cursor-pointer text-left"
                >
                  <Avatar name={c.username} src={c.avatar} size="sm" />
                  <div className="flex-1 min-w-0 text-sm font-semibold truncate">{c.username}</div>
                  <Plus className="w-4 h-4 text-[var(--accent)]" />
                </button>
              ))}
              {!addableContacts.length && <div className="text-center py-4 opacity-40 font-medium text-sm italic">No users to add</div>}
            </div>
          )}
        </div>
      )}

      {!isAdmin && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--input-bg)] px-4 py-3 text-xs font-medium text-[var(--text-muted)]">
          Only group admins can add members or manage admins.
        </div>
      )}

      <div className="space-y-2">
        <div className="text-xs font-semibold tracking-wide text-[var(--accent)] pl-2">Members</div>
        <div className="max-h-[280px] overflow-y-auto pr-1 space-y-1 custom-scrollbar">
          {members.map((m) => {
            const online = presence[m.id]?.online
            const src = m.avatar || avatarByUserId[m.id]
            return (
              <div key={m.id} className="w-full p-3 rounded-2xl flex items-center gap-3 bg-[var(--input-bg)] border border-[var(--border)]">
                <Avatar
                  name={m.username}
                  src={src}
                  size="sm"
                  online={online ?? null}
                  onClick={(e) => onAvatarClick(e, { src, name: m.username, userId: m.id })}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">
                    {m.username}
                    {m.id === meId && <span className="text-[var(--accent)] font-medium"> (You)</span>}
                    {adminIds.includes(m.id) && <span className="text-[var(--accent)] font-medium"> - Admin</span>}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {m.id === meId ? 'Group member' : online ? 'Online' : 'Offline'}
                  </p>
                </div>
                {m.id !== meId && onCallMember && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onCallMember(m, 'audio')}
                      className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                      aria-label={`Voice call ${m.username}`}
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onCallMember(m, 'video')}
                      className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                      aria-label={`Video call ${m.username}`}
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {isAdmin && m.id !== meId && (
                  <div className="flex items-center gap-1">
                    {adminIds.includes(m.id) ? (
                      adminIds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveAdmin(m.id)}
                          className="px-2.5 h-9 rounded-xl text-[10px] font-bold text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                          aria-label={`Remove admin from ${m.username}`}
                        >
                          Remove admin
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMakeAdmin(m.id)}
                        className="px-2.5 h-9 rounded-xl text-[10px] font-bold text-[var(--accent)] hover:bg-[var(--accent-light)] transition-all cursor-pointer"
                        aria-label={`Make ${m.username} admin`}
                      >
                        Make admin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m.id)}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
                      aria-label={`Remove ${m.username}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// â”€â”€â”€ Poll Modal Content (isolated to prevent ChatPage re-render on typing) â”€â”€
function PollModalContent({ onSend }) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])

  const handleSend = () => {
    const validOptions = options.filter(o => o.trim())
    if (!question.trim() || validOptions.length < 2) return
    onSend(question.trim(), validOptions)
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--accent)] pl-2">Question</div>
        <input
          value={question}
          onChange={e => setQuestion(e.target.value)}
          autoFocus
          placeholder="What are we voting on?"
          className="w-full h-12 bg-[var(--input-bg)] rounded-2xl px-5 text-sm font-bold border border-[var(--border)] focus:border-[var(--accent)] transition-all outline-none"
        />
      </div>

      <div className="space-y-3">
        <div className="text-xs font-semibold text-[var(--accent)] pl-2">Options</div>
        {options.map((opt, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              value={opt}
              onChange={e => setOptions(prev => prev.map((o, j) => j === i ? e.target.value : o))}
              placeholder={`Option ${i + 1}`}
              className="flex-1 h-11 bg-[var(--input-bg)] rounded-2xl px-5 text-xs font-bold border border-[var(--border)] focus:border-[var(--accent)] transition-all outline-none"
            />
            {options.length > 2 && (
              <button
                type="button"
                onClick={() => setOptions(prev => prev.filter((_, j) => j !== i))}
                className="w-11 h-11 rounded-2xl hover:bg-red-500/10 text-red-500 flex items-center justify-center transition-all"
                aria-label="Remove option"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
        {options.length < 6 && (
          <button
            type="button"
            onClick={() => setOptions(p => [...p, ''])}
            className="text-xs font-semibold text-[var(--accent)] pl-3 hover:underline cursor-pointer"
          >
            + Add option
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={handleSend}
        className="w-full h-14 rounded-3xl bg-[var(--accent)] text-white font-semibold text-sm shadow-xl hover:bg-[var(--accent-hover)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
      >
        Launch poll
      </button>
    </div>
  )
}

// â”€â”€â”€ Main Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function ChatPage() {
  const { token, user, setSession, logout } = useAuth()
  const api = useMemo(() => createApi(token), [token])
  const socketRef = useRef(null)
  const fileRef = useRef(null)
  const pfpRef = useRef(null)
  const groupPfpRef = useRef(null)
  const bottomRef = useRef(null)
  const emojiPickerRef = useRef(null)
  const emojiRootRef = useRef(null)
  const reactionPickerRef = useRef(null)

  // Core state
  const [conversations, setConversations] = useState([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [unread, setUnread] = useState({})
  const [presence, setPresence] = useState({})
  const [typing, setTyping] = useState({})
  const typingTimeoutRef = useRef(null)
  const [error, setError] = useState('')

  // UI state
  const [theme, setTheme] = useState(() => localStorage.getItem('rtchat:theme') || 'dark')
  const [wallpaper, setWallpaper] = useState(() => localStorage.getItem('rtchat:wallpaper') || 'dots')
  const [showEmoji, setShowEmoji] = useState(false)
  const [showReactionPicker, setShowReactionPicker] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showPinnedModal, setShowPinnedModal] = useState(false)
  const [showSavedModal, setShowSavedModal] = useState(false)
  const [showPollModal, setShowPollModal] = useState(false)
  const [userStatus, setUserStatus] = useState(() => {
    const raw = user?.statusLabel || localStorage.getItem('rtchat:status')
    if (!raw) return STATUS_OPTIONS[0]
    try {
      return resolveStatusOption(JSON.parse(raw))
    } catch {
      return resolveStatusOption(raw)
    }
  })
  const [customStatus, setCustomStatus] = useState(() => user?.customStatus || localStorage.getItem('rtchat:customstatus') || '')
  const [showStatusPicker, setShowStatusPicker] = useState(false)
  const [sidebar, setSidebar] = useState('chats')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [openMessageMenu, setOpenMessageMenu] = useState(null)

  const [dmOpen, setDmOpen] = useState(false)
  const [groupOpen, setGroupOpen] = useState(false)
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [contactsQuery, setContactsQuery] = useState('')
  const [contacts, setContacts] = useState([])
  const [groupName, setGroupName] = useState('')
  const [selected, setSelected] = useState({})
  const [forwardOpen, setForwardOpen] = useState(false)
  const [forwarding, setForwarding] = useState(null)

  const [replyingTo, setReplyingTo] = useState(null)
  const [editing, setEditing] = useState(null)

  const [pinnedMsgs, setPinnedMsgs] = useState(() => JSON.parse(localStorage.getItem('rtchat:pinned') || '{}'))
  const [savedMsgs, setSavedMsgs] = useState(() => JSON.parse(localStorage.getItem('rtchat:saved') || '[]'))

  // â”€â”€ Status state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [statusGroups, setStatusGroups] = useState([])
  const [showStatusViewer, setShowStatusViewer] = useState(false)
  const [statusViewerGroup, setStatusViewerGroup] = useState(0)
  const [showStatusCreator, setShowStatusCreator] = useState(false)

  // â”€â”€ Profile picture state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [myAvatar, setMyAvatar] = useState(() => user?.avatar || null)
  const [avatarPreview, setAvatarPreview] = useState(null)

  // â”€â”€ Call state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [activeCall, setActiveCall] = useState(null)
  const [incomingCall, setIncomingCall] = useState(null)
  const [showGroupCallPicker, setShowGroupCallPicker] = useState(false)
  const [groupCallType] = useState('audio')


  const active = useMemo(() => conversations.find((c) => c.id === activeId) || null, [conversations, activeId])

  // â”€â”€ Theme & Wallpaper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.documentElement.setAttribute('data-wallpaper', wallpaper)
    localStorage.setItem('rtchat:theme', theme)
    localStorage.setItem('rtchat:wallpaper', wallpaper)
  }, [theme, wallpaper])

  // â”€â”€ Persist â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => { localStorage.setItem('rtchat:pinned', JSON.stringify(pinnedMsgs)) }, [pinnedMsgs])
  useEffect(() => { localStorage.setItem('rtchat:saved', JSON.stringify(savedMsgs)) }, [savedMsgs])
  useEffect(() => {
    localStorage.setItem('rtchat:status', userStatus.label)
    localStorage.setItem('rtchat:customstatus', customStatus)
  }, [userStatus, customStatus])

  useEffect(() => {
    setMyAvatar(user?.avatar || null)
    if (user?.statusLabel) setUserStatus(resolveStatusOption(user.statusLabel))
    if (typeof user?.customStatus === 'string') setCustomStatus(user.customStatus)
  }, [user?.id, user?.avatar, user?.statusLabel, user?.customStatus])

  useEffect(() => {
    if (!token || !user?.id) return
    const timer = setTimeout(async () => {
      try {
        const res = await api.put('/auth/status-profile', {
          statusLabel: userStatus.label,
          customStatus,
        })
        if (res.data.user) setSession({ token, user: res.data.user })
      } catch { /* ignore */ }
    }, 500)
    return () => clearTimeout(timer)
  }, [api, token, user?.id, userStatus.label, customStatus, setSession])

  // â”€â”€ Outside Click â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (!showEmoji && !showReactionPicker && !openMessageMenu) return
    function handle(e) {
      if (emojiRootRef.current && !emojiRootRef.current.contains(e.target)) setShowEmoji(false)
      if (reactionPickerRef.current && !reactionPickerRef.current.contains(e.target)) setShowReactionPicker(null)
      if (openMessageMenu && !e.target.closest('[data-actions-root="true"]')) setOpenMessageMenu(null)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [showEmoji, showReactionPicker, openMessageMenu])

  useEffect(() => {
    setMobileSidebarOpen(false)
  }, [activeId])

  useEffect(() => {
    if (!avatarPreview) return
    function onKey(e) {
      if (e.key === 'Escape') setAvatarPreview(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [avatarPreview])

  // â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const displayNameForMessage = useCallback((msg) => {
    if (msg.senderId === user?.id) return user?.username || 'Me'
    return msg.senderUsername || msg.senderId
  }, [user])

  const displayNameForReply = useCallback((reply) => {
    if (!reply) return ''
    if (reply.senderId === user?.id) return user?.username || 'Me'
    return reply.senderUsername || reply.senderId
  }, [user])

  function absoluteUrl(url) {
    if (!url) return ''
    if (url.startsWith('http')) return url
    return `${API_URL}${url}`
  }

  const openAvatarPreview = useCallback((src, name) => {
    const displayName = name || 'Profile'
    if (!src && !displayName) return
    setAvatarPreview({ src: src || null, name: displayName })
  }, [])

  // â”€â”€ Conversations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const refreshConversations = useCallback(async (selectId) => {
    try {
      const res = await api.get('/conversations')
      setConversations(res.data.conversations)
      if (selectId) setActiveId(selectId)
      else if (!activeId && res.data.conversations[0]) setActiveId(res.data.conversations[0].id)
    } catch (e) { setError('Failed to load conversations') }
  }, [api, activeId])

  useEffect(() => {
    refreshConversations()
  }, []) // eslint-disable-next-line react-hooks/exhaustive-deps

  // â”€â”€ Load statuses â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const refreshStatuses = useCallback(async () => {
    try {
      const res = await api.get('/status')
      setStatusGroups(res.data.statuses || [])
    } catch { /* ignore */ }
  }, [api])

  useEffect(() => {
    refreshStatuses()
    const interval = setInterval(refreshStatuses, 60000) // refresh every minute
    return () => clearInterval(interval)
  }, [refreshStatuses])

  // â”€â”€ Socket â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    const s = createSocket(token)
    socketRef.current = s

    s.on('connect_error', () => setError('Connection issues detected'))
    s.on('presence:update', (p) => {
      if (p?.userId) setPresence((prev) => ({ ...prev, [p.userId]: { ...p } }))
    })
    s.on('conversation:new', (conv) => {
      setConversations(prev => prev.some(c => c.id === conv.id) ? prev : [conv, ...prev])
    })
    s.on('conversation:update', (payload) => {
      if (!payload?.id) return
      setConversations(prev => {
        if (!prev.some(c => c.id === payload.id) && payload.members) return [payload, ...prev]
        const next = prev.map(c => {
          if (c.id !== payload.id) return c
          return {
            ...c,
            ...(payload.lastMessageAt != null && { lastMessageAt: payload.lastMessageAt || c.lastMessageAt }),
            ...(payload.avatar != null && { avatar: payload.avatar }),
            ...(payload.name != null && { name: payload.name }),
            ...(payload.members != null && { members: payload.members }),
            ...(payload.adminIds != null && { adminIds: payload.adminIds }),
          }
        })
        return payload.lastMessageAt != null
          ? [...next].sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0))
          : next
      })
    })
    s.on('conversation:removed', ({ id }) => {
      if (!id) return
      setConversations(prev => prev.filter(c => c.id !== id))
      setMessages(prev => activeId === id ? [] : prev)
      setShowGroupInfo(false)
      if (activeId === id) setActiveId('')
    })
    s.on('message:new', (msg) => {
      // If the incoming message is from me, it should replace the optimistic pending message
      setMessages(prev => {
        const isMine = msg.senderId === user?.id
        // Filter out my optimistic message if this real one matches
        // Actually simpler: just filter duplicates by ID or treat it normally and let optimistic handle itself
        if (msg.conversationId !== activeId) return prev
        // Check if message already exists (e.g. from optimistic update that already got replaced)
        if (prev.some(m => m.id === msg.id)) return prev
        // If I sent it, try to replace my pending optimistic message
        if (isMine) {
          const pendingIdx = prev.findLastIndex(m => m.pending && m.text === msg.text)
          if (pendingIdx !== -1) {
            const next = [...prev]
            next[pendingIdx] = msg
            return next
          }
        }
        return [...prev, msg]
      })
      if (msg.conversationId !== activeId && msg.senderId !== user?.id) {
        setUnread(u => ({ ...u, [msg.conversationId]: (u[msg.conversationId] || 0) + 1 }))
      }
      setConversations(prev => prev.map(c => c.id === msg.conversationId ? { ...c, lastMessageAt: msg.createdAt } : c)
        .sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0)))
    })
    s.on('message:deleted', ({ messageId, deletedAt, deletedBy }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, deletedAt, deletedBy, text: '', file: null } : m))
    })
    s.on('typing:update', (p) => {
      if (p?.conversationId && p?.userId) {
        setTyping(prev => {
          const room = prev[p.conversationId] || {}
          return { ...prev, [p.conversationId]: { ...room, [p.userId]: { username: p.username, isTyping: p.isTyping } } }
        })
      }
    })
    s.on('message:reaction', ({ messageId, reactions }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions } : m))
    })
    s.on('message:edited', ({ messageId, text, editedAt }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, text, editedAt } : m))
    })
    s.on('poll:update', ({ messageId, text }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, text } : m))
    })
    s.on('message:receipt', ({ type, userId, messageIds }) => {
      setMessages(prev => prev.map(m => {
        if (!messageIds.includes(m.id)) return m
        const key = type === 'delivered' ? 'deliveredTo' : 'seenBy'
        const existing = m[key] || []
        if (existing.includes(userId)) return m
        return { ...m, [key]: [...existing, userId] }
      }))
    })

    // â”€â”€ Call events â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    s.on('call:incoming', (data) => {
      // data: { from, fromUsername, offer, callType }
      setIncomingCall(data)
    })

    return () => { s.disconnect(); socketRef.current = null }
  }, [token, activeId, user?.id])

  // â”€â”€ Load Content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (!activeId) return
    let alive = true
    setMessages([])
    setError('')
    setShowSearch(false)
    setSearchQuery('')
    ;(async () => {
      try {
        const res = await api.get(`/messages/${activeId}`)
        if (!alive) return
        setMessages(res.data.messages)
        socketRef.current?.emit('conversation:join', { conversationId: activeId })
        setUnread(u => ({ ...u, [activeId]: 0 }))
        const ids = res.data.messages.map(m => m.id)
        if (ids.length) {
          socketRef.current?.emit('message:delivered', { conversationId: activeId, messageIds: ids })
          socketRef.current?.emit('message:seen', { conversationId: activeId, messageIds: ids })
        }
      } catch (e) { setError('Failed to fetch messages') }
    })()
    return () => { alive = false; socketRef.current?.emit('conversation:leave', { conversationId: activeId }) }
  }, [activeId, api])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  // â”€â”€ Contacts â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const loadContacts = useCallback(async (q) => {
    try {
      const res = await api.get('/auth/users', { params: { q, limit: 20 } })
      setContacts(res.data.users)
    } catch (e) { setError('Failed to load contacts') }
  }, [api])

  const onSearchContacts = useCallback(async (e) => {
    const q = e.target.value
    setContactsQuery(q)
    await loadContacts(q.trim())
  }, [loadContacts])

  const openDmComposer = async () => {
    setDmOpen(true)
    setContactsQuery('')
    await loadContacts('')
  }

  const openGroupComposer = async () => {
    setGroupOpen(true)
    setContactsQuery('')
    setSelected({})
    setGroupName('')
    await loadContacts('')
  }

  useEffect(() => {
    if (showGroupInfo && active?.type === 'group') {
      setContactsQuery('')
      loadContacts('')
    }
  }, [showGroupInfo, active?.id, active?.type, loadContacts])

  const createDmWith = async (username) => {
    try {
      const res = await api.post('/conversations/dm', { username })
      setDmOpen(false)
      await refreshConversations(res.data.conversation.id)
    } catch (e) { setError('Failed to create DM') }
  }

  const createGroupNow = async (nameArg) => {
    const name = (nameArg ?? groupName).trim()
    const memberIds = Object.keys(selected).filter(id => selected[id])
    if (name.length < 2) return setError('Group name too short')
    if (memberIds.length < 2) return setError('Select at least 2 members')
    try {
      const res = await api.post('/conversations/group', { name, memberIds })
      setGroupOpen(false)
      setGroupName('')
      setSelected({})
      await refreshConversations(res.data.conversation.id)
      setShowGroupInfo(true)
    } catch (e) { setError('Failed to create group') }
  }

  const addGroupMember = async (memberId) => {
    if (!activeId) return
    try {
      const res = await api.post(`/conversations/${activeId}/members`, { memberId })
      if (res.data.conversation) {
        setConversations(prev => prev.map(c => c.id === activeId ? res.data.conversation : c))
      }
      setContactsQuery('')
      await loadContacts('')
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to add member')
    }
  }

  const renameGroup = async (name) => {
    if (!activeId) return
    try {
      const res = await api.put(`/conversations/${activeId}/name`, { name })
      if (res.data.conversation) {
        setConversations(prev => prev.map(c => c.id === activeId ? res.data.conversation : c))
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to rename group')
      throw e
    }
  }

  const removeGroupMember = async (memberId) => {
    if (!activeId) return
    try {
      const res = await api.delete(`/conversations/${activeId}/members/${memberId}`)
      if (res.data.conversation) {
        setConversations(prev => prev.map(c => c.id === activeId ? res.data.conversation : c))
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to remove member')
    }
  }

  const makeGroupAdmin = async (memberId) => {
    if (!activeId) return
    try {
      const res = await api.put(`/conversations/${activeId}/admins/${memberId}`)
      if (res.data.conversation) {
        setConversations(prev => prev.map(c => c.id === activeId ? res.data.conversation : c))
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to make admin')
    }
  }

  const removeGroupAdmin = async (memberId) => {
    if (!activeId) return
    try {
      const res = await api.delete(`/conversations/${activeId}/admins/${memberId}`)
      if (res.data.conversation) {
        setConversations(prev => prev.map(c => c.id === activeId ? res.data.conversation : c))
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to remove admin')
    }
  }

  // â”€â”€ Actions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const sendMessage = useCallback((e) => {
    e?.preventDefault()
    if (!activeId) return
    if (editing?.messageId) {
      const nextText = text.trim()
      if (!nextText) return
      socketRef.current?.emit('message:edit', { conversationId: activeId, messageId: editing.messageId, text: nextText })
      setEditing(null); setText('')
      return
    }

    const trimmed = text.trim()
    if (!trimmed) return
    setText('')
    const replyToMsg = replyingTo
    setReplyingTo(null)

    // Optimistic message
    const tempId = `temp-${Date.now()}`
    const optimistic = {
      id: tempId,
      conversationId: activeId,
      senderId: user?.id,
      senderUsername: user?.username,
      kind: 'text',
      text: trimmed,
      replyTo: replyToMsg,
      createdAt: new Date().toISOString(),
      pending: true
    }
    setMessages(prev => [...prev, optimistic])

    socketRef.current?.emit('message:send', { 
      conversationId: activeId, 
      kind: 'text', 
      text: trimmed, 
      replyTo: replyToMsg?.id 
    }, (ack) => {
      if (!ack?.ok) {
        setError(ack?.error || 'Failed to send')
        // Remove optimistic message on error
        setMessages(prev => prev.filter(m => m.id !== tempId))
      }
    })
  }, [activeId, text, user, editing, replyingTo])

  async function onPickFile(e) {
    const file = e.target.files?.[0]
    if (!file || !activeId) return
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await api.post('/uploads', form)
      const f = res.data.file
      const rTo = replyingTo?.id || null
      setReplyingTo(null)
      socketRef.current?.emit('message:send', { conversationId: activeId, kind: 'file', file: f, replyTo: rTo }, (ack) => {
        if (!ack?.ok) setError('File upload failed')
      })
    } catch (e) { setError('Upload error') }
  }

  function startForward(msg) { setForwarding(msg); setForwardOpen(true) }
  function forwardTo(cid) {
    const fData = forwarding.kind === 'file' ? { file: forwarding.file } : { text: resetForwardedPollVotes(forwarding.text) }
    socketRef.current?.emit('message:send', { 
      conversationId: cid, 
      kind: forwarding.kind, 
      ...fData, 
      forwardedFrom: { 
        messageId: forwarding.id, 
        senderUsername: forwarding.senderUsername 
      } 
    })
    setForwardOpen(false); setForwarding(null)
  }

  function toggleReaction(msg, emoji) {
    socketRef.current?.emit('message:react', { conversationId: activeId, messageId: msg.id, emoji })
    setShowReactionPicker(null)
  }

  function deleteMsg(msg) {
    socketRef.current?.emit('message:delete', { conversationId: activeId, messageId: msg.id })
  }

  function onTyping(val) {
    setText(val)
    if (!activeId) return
    socketRef.current?.emit('typing', { conversationId: activeId, isTyping: true })
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit('typing', { conversationId: activeId, isTyping: false })
    }, 1000)
  }

  function receiptFor(msg) {
    if (msg.senderId !== user?.id) return null
    const others = active?.members?.filter(m => m.id !== user?.id) || []
    if (!others.length) return { tick: 'âœ“', seenByAll: false }
    const seenCount = (msg.seenBy || []).filter(id => id !== user?.id).length
    const delCount = (msg.deliveredTo || []).filter(id => id !== user?.id).length
    return { tick: seenCount > 0 ? 'âœ“âœ“' : delCount > 0 ? 'âœ“âœ“' : 'âœ“', seenByAll: seenCount >= others.length }
  }

  const togglePin = (msg) => {
    setPinnedMsgs(prev => {
      const list = prev[activeId] || []
      const exists = list.some(m => m.id === msg.id)
      return { ...prev, [activeId]: exists ? list.filter(m => m.id !== msg.id) : [msg, ...list] }
    })
  }

  const toggleSave = (msg) => {
    setSavedMsgs(prev => prev.some(m => m.id === msg.id) ? prev.filter(m => m.id !== msg.id) : [{ ...msg, savedAt: new Date().toISOString() }, ...prev])
  }

  const isPinned = (msgId) => (pinnedMsgs[activeId] || []).some(m => m.id === msgId)
  const isSaved = (msgId) => savedMsgs.some(m => m.id === msgId)

  const sendPoll = (question, validOptions) => {
    const pData = { question, options: validOptions.map(t => ({ text: t, votes: [] })) }
    const msgText = `[POLL]${JSON.stringify(pData)}[/POLL]`
    socketRef.current?.emit('message:send', { conversationId: activeId, kind: 'text', text: msgText })
    setShowPollModal(false)
  }

  const votePoll = (messageId, idx) => {
    socketRef.current?.emit('poll:vote', { conversationId: activeId, messageId, optionIndex: idx }, (res) => {
      if (res && !res.ok) setError(res.error || 'Could not update poll vote.')
    })
  }

  // â”€â”€ Status actions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const postStatus = async ({ type, content, caption, bgColor }) => {
    try {
      await api.post('/status', { type, content, caption, bgColor })
      await refreshStatuses()
    } catch { /* ignore */ }
  }

  const viewStatus = async (statusId) => {
    try { await api.post(`/status/${statusId}/view`) } catch { /* ignore */ }
  }

  const deleteStatus = async (statusId) => {
    try {
      await api.delete(`/status/${statusId}`)
      await refreshStatuses()
    } catch { /* ignore */ }
  }

  const openStatusViewer = (groupIdx) => {
    setStatusViewerGroup(groupIdx)
    setShowStatusViewer(true)
  }

  // â”€â”€ Call actions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const startCallTo = useCallback((callType, peer) => {
    if (!peer?.id || !activeId) return
    setActiveCall({
      type: 'outgoing',
      peerId: peer.id,
      peerUsername: peer.username,
      callType,
      conversationId: activeId,
    })
  }, [activeId])

  const startCall = useCallback((callType) => {
    if (active?.type === 'dm') {
      const partner = active?.members?.find((m) => m.id !== user?.id)
      if (!partner) return
      startCallTo(callType, partner)
      return
    }
    if (active?.type === 'group') {
      setActiveCall({
        type: 'outgoing',
        isGroup: true,
        peerUsername: conversationTitle(active, user?.id),
        groupName: conversationTitle(active, user?.id),
        callType,
        conversationId: active.id,
      })
    }
  }, [active, user?.id, startCallTo])

  const startGroupMemberCall = useCallback((member, callType) => {
    setShowGroupCallPicker(false)
    startCallTo(callType, member)
  }, [startCallTo])

  const acceptIncomingCall = () => {
    if (!incomingCall) return
    setActiveCall({
      type: 'incoming',
      isGroup: !!incomingCall.isGroup,
      peerId: incomingCall.from,
      peerUsername: incomingCall.fromUsername,
      groupName: incomingCall.groupName,
      callType: incomingCall.callType,
      offer: incomingCall.offer,
      conversationId: incomingCall.conversationId,
    })
    setIncomingCall(null)
  }

  const rejectIncomingCall = () => {
    if (!incomingCall) return
    socketRef.current?.emit('call:reject', {
      to: incomingCall.from,
      conversationId: incomingCall.conversationId,
      callType: incomingCall.callType,
    })
    setIncomingCall(null)
  }

  // â”€â”€ Profile picture upload â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const onPickPfp = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const form = new FormData()
      form.append('avatar', file)
      const res = await api.put('/auth/avatar', form)
      const nextUser = res.data.user || { ...user, avatar: res.data.avatar }
      setMyAvatar(nextUser.avatar || res.data.avatar)
      setSession({ token, user: nextUser })
      setConversations(prev => prev.map(c => ({
        ...c,
        members: c.members?.map(m => m.id === user?.id ? { ...m, avatar: nextUser.avatar || res.data.avatar } : m) || c.members,
      })))
    } catch {
      setError('Failed to update profile picture')
    }
    e.target.value = ''
  }

  const onPickGroupPfp = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !activeId || active?.type !== 'group') return
    try {
      const form = new FormData()
      form.append('avatar', file)
      const res = await api.put(`/conversations/${activeId}/avatar`, form)
      setConversations(prev => prev.map(c => c.id === activeId ? { ...c, avatar: res.data.avatar } : c))
    } catch {
      setError('Failed to update group photo')
    }
    e.target.value = ''
  }

  // â”€â”€ Status ring helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const statusGroupByUserId = useMemo(() => {
    const map = {}
    statusGroups.forEach((g, idx) => { map[g.userId] = { ...g, idx } })
    return map
  }, [statusGroups])

  const avatarByUserId = useMemo(() => {
    const map = {}
    conversations.forEach((c) => {
      (c.members || []).forEach((m) => {
        if (m?.id && m.avatar) map[m.id] = m.avatar
      })
    })
    if (user?.id && myAvatar) map[user.id] = myAvatar
    return map
  }, [conversations, user?.id, myAvatar])

  function userHasStatus(userId) { return !!statusGroupByUserId[userId] }
  function userHasUnviewed(userId) {
    const g = statusGroupByUserId[userId]
    return g ? g.statuses.some(s => !s.viewed) : false
  }

  const handleAvatarActivate = useCallback((e, { src, name, userId }) => {
    e?.stopPropagation?.()
    e?.preventDefault?.()
    const resolvedSrc = src || (userId ? avatarByUserId[userId] : null)
    const displayName = name || (userId ? active?.members?.find(m => m.id === userId)?.username : null) || 'Profile'
    if (resolvedSrc || displayName) {
      openAvatarPreview(resolvedSrc, displayName)
      return
    }
    if (userId && statusGroupByUserId[userId]) {
      openStatusViewer(statusGroupByUserId[userId].idx)
    }
  }, [openAvatarPreview, statusGroupByUserId, avatarByUserId, active?.members])

  // â”€â”€ Computed â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const filteredMessages = useMemo(() => {
    if (!searchQuery) return messages
    return messages.filter(m => m.text?.toLowerCase().includes(searchQuery.toLowerCase()))
  }, [messages, searchQuery])

  const groupedMessages = useMemo(() => {
    const res = []
    let last = ''
    filteredMessages.forEach(m => {
      const date = formatDate(m.createdAt)
      if (date !== last) { res.push({ type: 'date', label: date }); last = date }
      res.push({ type: 'message', data: m })
    })
    return res
  }, [filteredMessages])

  const typingUsers = useMemo(() => {
    return Object.entries(typing[activeId] || {})
      .filter(([uid, v]) => uid !== user?.id && v?.isTyping)
      .map(([, v]) => v.username)
  }, [typing, activeId, user?.id])

  const activePinned = pinnedMsgs[activeId] || []
  const dmPartner = active?.type === 'dm' ? active?.members?.find(m => m.id !== user?.id) : null
  const partnerPresence = dmPartner ? presence[dmPartner.id] : null
  const activeAvatar = active ? conversationAvatar(active, user?.id, avatarByUserId) : null
  const groupCallMembers = useMemo(() => {
    if (active?.type !== 'group') return []
    return (active.members || []).filter((m) => m.id !== user?.id)
  }, [active, user?.id])

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="h-screen flex overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      
      {/* â”€â”€ Sidebar â”€â”€ */}
      {mobileSidebarOpen && <button type="button" aria-label="Close sidebar" className="md:hidden fixed inset-0 z-30 bg-black/40" onClick={() => setMobileSidebarOpen(false)} />}
      <aside className={`fixed md:static inset-y-0 left-0 z-40 w-[18.5rem] sm:w-80 md:w-80 flex-shrink-0 flex flex-col border-r border-[var(--border)] bg-[var(--sidebar-bg)] transform transition-transform duration-200 ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="p-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-4">
            <div className="relative group flex-shrink-0">
              <Avatar
                name={user?.username}
                src={myAvatar}
                size="md"
                online={true}
                hasStatus={userHasStatus(user?.id)}
                hasUnviewedStatus={false}
                onClick={(e) => handleAvatarActivate(e, { src: myAvatar, name: user?.username, userId: user?.id })}
              />
              <button
                type="button"
                className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[var(--accent)] border-2 border-[var(--sidebar-bg)] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-lg"
                onClick={() => pfpRef.current?.click()}
                aria-label="Change profile picture"
              >
                <Camera className="w-3 h-3 text-white" />
              </button>
            </div>
            <input ref={pfpRef} type="file" accept="image/*" className="hidden" onChange={onPickPfp} />
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm truncate">
                {user?.username}
              </div>
              <div className="text-xs font-medium opacity-70 truncate" style={{ color: userStatus.color }}>
                {customStatus || userStatus.label}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="w-9 h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--bg-hover)] transition-all cursor-pointer" aria-label="Toggle theme">
                {theme === 'dark' ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
              </button>
              <button onClick={() => setShowSettings(true)} className="w-9 h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--bg-hover)] transition-all cursor-pointer" aria-label="Open settings">
                <Settings className="w-4.5 h-4.5" />
              </button>
              <button onClick={logout} className="w-9 h-9 flex items-center justify-center rounded-2xl hover:bg-red-500/10 text-red-500 transition-all cursor-pointer" aria-label="Log out">
                <LogOut className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>
          
          {showStatusPicker && (
            <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] overflow-hidden shadow-2xl pop-in glass">
              <div className="p-3 border-b border-[var(--border)] bg-[var(--input-bg)]">
                <input value={customStatus} onChange={e => setCustomStatus(e.target.value)} 
                       placeholder="Set status text..."
                       className="w-full bg-[var(--input-bg)] rounded-xl px-3 py-2 text-sm outline-none border border-[var(--border)] focus:border-[var(--accent)] transition-all" />
              </div>
              {STATUS_OPTIONS.map(opt => (
                <button key={opt.label} onClick={() => { setUserStatus(opt); setShowStatusPicker(false) }}
                        className="w-full px-4 py-2.5 flex items-center gap-3 text-sm font-medium hover:bg-[var(--bg-hover)] transition-colors cursor-pointer first:pt-3 last:pb-3">
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex border-b border-[var(--border)] px-3 pt-2">
          {['chats', 'status', 'saved'].map(t => (
            <button key={t} onClick={() => setSidebar(t)} 
                    className={`flex-1 py-3 text-xs font-semibold transition-all relative ${sidebar === t ? 'text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>
              {t === 'chats' ? <div className="flex items-center justify-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Chats</div> : t === 'status' ? <div className="flex items-center justify-center gap-1.5"><Camera className="w-3.5 h-3.5" /> Status</div> : <div className="flex items-center justify-center gap-1.5"><Star className="w-3.5 h-3.5" /> Saved</div>}
              {sidebar === t && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-1 bg-[var(--accent)] rounded-full" />}
            </button>
          ))}
        </div>

        <div className="p-4 flex gap-2">
          <button onClick={openDmComposer} className="flex-1 h-11 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold shadow-lg hover:bg-[var(--accent-hover)] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer">
            <Plus className="w-4 h-4" /> New chat
          </button>
          <button onClick={openGroupComposer} className="w-11 h-11 border border-[var(--border)] rounded-2xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer" aria-label="Create group">
            <Users className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar px-2 space-y-1 pb-4">
          {sidebar === 'chats' ? conversations.map(c => {
            const title = conversationTitle(c, user?.id)
            const activeMatch = c.id === activeId
            const uCount = unread[c.id] || 0
            const part = c.type === 'dm' ? c.members.find(m => m.id !== user?.id) : null
            const isOnline = part ? presence[part.id]?.online : false
            const partHasStatus = part ? userHasStatus(part.id) : false
            const partHasUnviewed = part ? userHasUnviewed(part.id) : false
            const listAvatar = conversationAvatar(c, user?.id, avatarByUserId)
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveId(c.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setActiveId(c.id)
                  }
                }}
                className={`w-full p-3.5 rounded-3xl flex items-center gap-4 transition-all group relative cursor-pointer ${activeMatch ? 'bg-[var(--accent-light)] border border-[var(--accent-glow)]' : 'hover:bg-[var(--bg-hover)] border border-transparent'}`}
              >
                <Avatar
                  name={title}
                  src={listAvatar}
                  size="md"
                  online={part ? isOnline : null}
                  hasStatus={partHasStatus}
                  hasUnviewedStatus={partHasUnviewed}
                  onClick={(e) => {
                    if (c.type === 'group') {
                      handleAvatarActivate(e, { src: listAvatar, name: title })
                    } else {
                      handleAvatarActivate(e, { src: part?.avatar, name: title, userId: part?.id })
                    }
                  }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className={`text-sm font-bold truncate ${activeMatch ? 'text-[var(--accent)]' : ''}`}>{title}</span>
                    <span className="text-[10px] font-bold opacity-30 group-hover:opacity-60 transition-opacity">
                      {c.lastMessageAt ? new Date(c.lastMessageAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)] truncate font-medium">
                      {c.type === 'dm' ? (isOnline ? 'Online now' : 'Seen recently') : `${c.members.length} members`}
                    </span>
                      {uCount > 0 && <span className="bg-[var(--accent)] text-white text-xs font-semibold px-1.5 py-0.5 rounded-lg shadow-lg">{uCount}</span>}
                  </div>
                </div>
              </div>
            )
          }) : sidebar === 'status' ? (
            <div className="space-y-2 pt-1">
              {/* My status */}
              <div className="px-2 py-1">
                <div className="text-[10px] font-bold tracking-widest text-[var(--text-muted)] uppercase mb-2 pl-1">My status</div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const ownStatusGroup = statusGroupByUserId[user?.id]
                      if (ownStatusGroup) openStatusViewer(ownStatusGroup.idx)
                      else setShowStatusCreator(true)
                    }}
                    className="flex-1 min-w-0 p-3 rounded-2xl flex items-center gap-3 hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                  >
                    <div className="relative">
                      <Avatar
                        name={user?.username}
                        src={myAvatar}
                        size="md"
                        hasStatus={userHasStatus(user?.id)}
                        hasUnviewedStatus={false}
                        onClick={(e) => handleAvatarActivate(e, { src: myAvatar, name: user?.username, userId: user?.id })}
                      />
                      {!userHasStatus(user?.id) && (
                        <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--accent)] flex items-center justify-center border-2 border-[var(--sidebar-bg)]">
                          <Plus className="w-2.5 h-2.5 text-white" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <div className="text-sm font-semibold">My status</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {userHasStatus(user?.id) ? `${statusGroupByUserId[user?.id]?.statuses?.length} update(s)` : 'Tap to add status update'}
                      </div>
                    </div>
                  </button>
                  {userHasStatus(user?.id) && (
                    <button
                      type="button"
                      onClick={() => setShowStatusCreator(true)}
                      className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center shadow-lg hover:bg-[var(--accent-hover)] active:scale-95 transition-all cursor-pointer"
                      aria-label="Add another status update"
                      title="Add another status update"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Contacts statuses */}
              {statusGroups.filter(g => g.userId !== user?.id).length > 0 && (
                <div className="px-2">
                  <div className="text-[10px] font-bold tracking-widest text-[var(--text-muted)] uppercase mb-2 pl-1">Recent updates</div>
                  {statusGroups.filter(g => g.userId !== user?.id).map((g) => (
                    <div
                      key={g.userId}
                      role="button"
                      tabIndex={0}
                      onClick={() => openStatusViewer(g.idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openStatusViewer(g.idx)
                        }
                      }}
                      className="w-full p-3 rounded-2xl flex items-center gap-3 hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                    >
                      <Avatar
                        name={g.username}
                        src={avatarByUserId[g.userId]}
                        size="md"
                        hasStatus={true}
                        hasUnviewedStatus={g.statuses.some(s => !s.viewed)}
                        onClick={(e) => handleAvatarActivate(e, { src: avatarByUserId[g.userId], name: g.username, userId: g.userId })}
                      />
                      <div className="flex-1 min-w-0 text-left">
                        <div className="text-sm font-semibold">{g.username}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {g.statuses.some(s => !s.viewed) ? `${g.statuses.filter(s => !s.viewed).length} new` : 'Viewed'} Â· {g.statuses.length} update(s)
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {statusGroups.filter(g => g.userId !== user?.id).length === 0 && !userHasStatus(user?.id) && (
                <div className="text-center py-16 opacity-40 text-sm font-medium italic">No status updates yet</div>
              )}
            </div>
          ) : savedMsgs.map(m => (
            <div key={m.id} className="p-4 rounded-3xl bg-[var(--bg-elevated)] border border-[var(--border)] group relative overflow-hidden">
               <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[var(--accent)]">{m.senderUsername}</span>
                  <button onClick={() => toggleSave(m)} className="text-amber-400 hover:scale-125 transition-transform" aria-label="Unsave message"><Star className="w-3.5 h-3.5 fill-amber-400" /></button>
               </div>
               <button type="button" className="text-left text-sm font-medium line-clamp-2 mb-1 cursor-pointer hover:underline" onClick={() => setActiveId(m.conversationId)}>
                  {m.kind === 'file' ? `[File] ${m.file.name}` : m.text}
               </button>
               <div className="text-xs font-medium opacity-40 text-right">{formatDate(m.savedAt)}</div>
            </div>
          ))}
        </div>
      </aside>

      {/* â”€â”€ Main â”€â”€ */}
      <main className="flex-1 flex flex-col min-w-0 bg-[var(--bg-base)]">
        
        {/* Header */}
        <div className="h-18 flex-shrink-0 flex items-center justify-between px-4 md:px-6 border-b border-[var(--border)] backdrop-blur-3xl bg-[var(--header-bg)] z-10">
          {active ? (
            <>
              <div className="flex items-center gap-4 min-w-0">
                <Avatar
                  name={conversationTitle(active, user?.id)}
                  src={activeAvatar}
                  size="md"
                  online={dmPartner ? partnerPresence?.online : null}
                  hasStatus={dmPartner ? userHasStatus(dmPartner.id) : false}
                  hasUnviewedStatus={dmPartner ? userHasUnviewed(dmPartner.id) : false}
                  onClick={(e) => {
                    if (active.type === 'group') {
                      setShowGroupInfo(true)
                    } else {
                      handleAvatarActivate(e, {
                        src: activeAvatar,
                        name: conversationTitle(active, user?.id),
                        userId: dmPartner?.id,
                      })
                    }
                  }}
                />
                <div className="min-w-0">
                  {active.type === 'group' ? (
                    <button
                      type="button"
                      onClick={() => setShowGroupInfo(true)}
                      className="block max-w-full font-semibold text-base tracking-tight truncate hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                      title="Open group info"
                    >
                      {conversationTitle(active, user?.id)}
                    </button>
                  ) : (
                    <h2 className="font-semibold text-base tracking-tight truncate">{conversationTitle(active, user?.id)}</h2>
                  )}
                  <p className="text-xs font-medium opacity-60 flex items-center gap-2">
                    {active.type === 'dm' ? (
                      partnerPresence?.online ? <><span className="w-1.5 h-1.5 rounded-full bg-cyan-400" /> Online</> : <><span className="w-1.5 h-1.5 rounded-full bg-gray-500" /> Offline</>
                    ) : (
                      <button type="button" onClick={() => setShowGroupInfo(true)} className="flex items-center gap-1 hover:text-[var(--accent)] cursor-pointer">
                        <Users className="w-3 h-3" /> {active.members.length} members
                      </button>
                    )}
                    {activePinned.length > 0 && <button type="button" className="flex items-center gap-1 ml-2 text-[var(--accent)] cursor-pointer hover:underline" onClick={() => setShowPinnedModal(true)}><Pin className="w-2.5 h-2.5" /> {activePinned.length} pinned</button>}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="md:hidden w-10 h-10 rounded-2xl flex items-center justify-center transition-all cursor-pointer hover:bg-[var(--bg-hover)]" onClick={() => setMobileSidebarOpen(true)} aria-label="Open sidebar">
                  <Menu className="w-4.5 h-4.5" />
                </button>
                {(active.type === 'dm' || active.type === 'group') && (
                  <>
                    <button
                      type="button"
                      onClick={() => startCall('audio')}
                      disabled={active.type === 'group' && groupCallMembers.length === 0}
                      className="w-10 h-10 rounded-2xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label={active.type === 'group' ? 'Start group voice call' : 'Audio call'}
                    >
                      <Phone className="w-4.5 h-4.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall('video')}
                      disabled={active.type === 'group' && groupCallMembers.length === 0}
                      className="w-10 h-10 rounded-2xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label={active.type === 'group' ? 'Start group video call' : 'Video call'}
                    >
                      <Video className="w-4.5 h-4.5" />
                    </button>
                  </>
                )}
                <button onClick={() => setShowSearch(!showSearch)} className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${showSearch ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--bg-hover)]'}`} aria-label="Toggle search">
                  <Search className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => active?.type === 'group' && setShowGroupInfo(true)}
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer ${active?.type === 'group' ? '' : 'opacity-40 cursor-default'}`}
                  aria-label="Group info"
                  disabled={active?.type !== 'group'}
                >
                  <Info className="w-4.5 h-4.5" />
                </button>
              </div>
            </>
          ) : (
             <div className="flex items-center gap-4 opacity-30">
                <div className="w-10 h-10 bg-[var(--bg-elevated)] rounded-2xl animate-pulse" />
                <div className="space-y-2">
                   <div className="w-32 h-3 bg-[var(--bg-elevated)] rounded-full animate-pulse" />
                   <div className="w-20 h-2 bg-[var(--bg-elevated)] rounded-full animate-pulse" />
                </div>
             </div>
          )}
        </div>

        {/* Search */}
        {showSearch && (
          <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex items-center gap-4 pop-in glass">
            <Search className="w-4 h-4 text-[var(--accent)]" />
            <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoFocus
                   placeholder="Search in conversation..."
                   className="flex-1 bg-transparent border-none outline-none text-sm font-medium" />
            <button onClick={() => { setShowSearch(false); setSearchQuery('') }} className="p-2 hover:bg-[var(--bg-hover)] rounded-xl"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto chat-bg custom-scrollbar relative px-3 sm:px-4 md:px-6 py-6 md:py-8" style={{ scrollBehavior: 'smooth' }}>
          <div className="w-full space-y-4">
            {groupedMessages.map((item, idx) => {
              if (item.type === 'date') return (
                <div key={idx} className="flex items-center gap-4 py-6 px-4">
                  <div className="flex-1 h-px bg-[var(--border)]" />
                  <span className="text-xs font-semibold tracking-wide opacity-40 whitespace-nowrap">{item.label}</span>
                  <div className="flex-1 h-px bg-[var(--border)]" />
                </div>
              )

              const m = item.data
              const mine = m.senderId === user?.id
              const rc = receiptFor(m)
              const hasP = isPinned(m.id)
              const hasS = isSaved(m.id)
              const deleted = !!m.deletedAt
              
              const pMatch = m.text?.match(/^\[POLL\]([\s\S]*?)\[\/POLL\]$/)
              const poll = pMatch ? (() => { try { return JSON.parse(pMatch[1]) } catch { return null } })() : null
              // Also handle old format: "ðŸ“Š Poll: question\n1. opt\n2. opt\n[poll:poll-xxx]"
              const oldPollMatch = !poll && m.text?.match(/\[poll:(poll-\d+)\]/)
              const oldPollData = oldPollMatch ? (() => {
                const lines = m.text.replace(/\[poll:(poll-\d+)\]/, '').trim().split('\n')
                const question = lines[0]?.replace(/^ðŸ“Š Poll:\s*/, '').trim() || 'Poll'
                const options = lines.slice(1).filter(l => /^\d+\./.test(l)).map(l => ({ text: l.replace(/^\d+\.\s*/, '').trim(), votes: [] }))
                return options.length >= 2 ? { question, options, _oldId: oldPollMatch[1] } : null
              })() : null
              const activePoll = poll || oldPollData
              const dText = activePoll ? null : m.text
              const content = searchQuery ? highlightSearch(dText, searchQuery) : highlightMentions(dText)

              return (
                <div key={m.id} className={`group flex flex-col ${mine ? 'items-end' : 'items-start'} ${m.pending ? 'opacity-70 scale-[0.98]' : ''} transition-all`}>
                  
                  {active?.type === 'group' && !mine && (
                    <span className="text-xs font-semibold text-[var(--accent)] ml-1 mb-1.5">{m.senderUsername}</span>
                  )}

                  <div className={`relative flex items-center gap-2 max-w-[98%] md:max-w-[90%] ${mine ? 'flex-row-reverse' : ''}`}>
                    {!mine && (
                      <Avatar 
                        name={m.senderUsername} 
                        src={active?.members?.find(mem => mem.id === m.senderId)?.avatar}
                        size="sm" 
                        onClick={(e) => handleAvatarActivate(e, { 
                          src: active?.members?.find(mem => mem.id === m.senderId)?.avatar, 
                          name: m.senderUsername, 
                          userId: m.senderId 
                        })}
                      />
                    )}
                    <div className={`shadow-lg px-4 py-3 rounded-3xl transition-transform ${mine ? 'text-white rounded-tr-sm' : 'bg-[var(--other-bg)] rounded-tl-sm border border-[var(--border)]'}`} style={mine ? { background: 'var(--mine-bg)' } : undefined}>
                      
                      {m.forwardedFrom && (
                         <div className="mb-2 text-xs font-medium opacity-60 flex items-center gap-1.5 border-b border-white/10 pb-1.5">
                            <Forward className="w-3 h-3" /> Forwarded from {m.forwardedFrom.senderUsername}
                         </div>
                      )}

                      {m.replyTo && (
                         <div className={`mb-3 pl-3 border-l-2 py-1 bg-[var(--input-bg)] rounded-xl ${mine ? 'border-white/40' : 'border-[var(--accent)]'}`}>
                            <div className="text-xs font-medium opacity-70 mb-0.5">{displayNameForReply(m.replyTo)}</div>
                            <div className="text-xs font-medium opacity-80 line-clamp-1 italic">
                               {m.replyTo.deletedAt ? 'Deleted' : (m.replyTo.kind === 'file' ? `[File] ${m.replyTo.file.name}` : m.replyTo.text)}
                            </div>
                         </div>
                      )}

                      {deleted ? (
                         <p className="text-sm opacity-50 font-medium tracking-wide flex items-center gap-2"><Trash2 className="w-3.5 h-3.5" /> Message deleted</p>
                      ) : m.kind === 'file' ? (
                        <div className="space-y-3">
                           {m.file.mime?.startsWith('image/') && <img src={absoluteUrl(m.file.url)} className="max-w-xs rounded-2xl shadow-2xl border border-white/5" onClick={() => window.open(absoluteUrl(m.file.url))} />}
                           {m.file.mime?.startsWith('video/') && <video src={absoluteUrl(m.file.url)} controls className="max-w-xs rounded-2xl" />}
                           <a href={absoluteUrl(m.file.url)} target="_blank" className="flex items-center gap-2.5 text-xs font-bold hover:underline">
                              <div className="w-8 h-8 rounded-xl bg-[var(--input-bg)] flex items-center justify-center"><Paperclip className="w-4 h-4" /></div>
                              <div className="min-w-0 flex-1">
                                 <div className="truncate">{m.file.name}</div>
                                 <div className="opacity-50 text-xs">{(m.file.size / 1024).toFixed(1)} KB â€¢ Download</div>
                              </div>
                           </a>
                        </div>
                      ) : activePoll ? (
                        <PollMessage 
                          poll={activePoll} 
                          myId={user?.id} 
                          members={active?.members || []}
                          onVote={activePoll._oldId ? null : idx => votePoll(m.id, idx)} 
                        />
                      ) : (
                        <p className="whitespace-pre-wrap break-words text-sm font-medium leading-relaxed">{content}</p>
                      )}

                      <div className={`mt-2 flex items-center gap-2.5 justify-end text-xs font-medium opacity-70 ${mine ? 'text-white' : ''}`}>
                         {m.editedAt && <span>Edited</span>}
                         <span>{formatTime(m.createdAt)}</span>
                         {mine && rc && <Receipt receipt={rc.tick} seenByAll={rc.seenByAll} />}
                         {hasP && <Pin className="w-2.5 h-2.5 fill-[var(--accent)]" />}
                         {hasS && <Star className="w-2.5 h-2.5 fill-amber-400" />}
                      </div>
                    </div>

                    <div className={`flex flex-col gap-1 transition-all duration-300 opacity-0 group-hover:opacity-100 ${mine ? 'items-end' : 'items-start'}`}>
                       {!deleted && (
                          <>
                             <button onClick={() => setShowReactionPicker(m.id)} className="w-8 h-8 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer" aria-label="Add reaction"><Smile className="w-4 h-4" /></button>
                             <button onClick={() => setReplyingTo(m)} className="w-8 h-8 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer" aria-label="Reply"><Reply className="w-4 h-4" /></button>
                             <div className="relative" data-actions-root="true">
                                <button type="button" onClick={() => setOpenMessageMenu(prev => prev === m.id ? null : m.id)} className="w-8 h-8 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all cursor-pointer" aria-label="Message actions"><MoreVertical className="w-4 h-4" /></button>
                                {openMessageMenu === m.id && (
                                <div className={`absolute bottom-0 ${mine ? 'right-full mr-2' : 'left-full ml-2'} py-2 px-1 rounded-3xl bg-[var(--bg-elevated)] border border-[var(--border)] shadow-2xl flex flex-col gap-1 z-20 glass min-w-[124px]`}>
                                   <button onClick={() => { togglePin(m); setOpenMessageMenu(null) }} className="px-3 py-1.5 text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-hover)] transition-all rounded-2xl"><Pin className="w-3 h-3" /> {hasP ? 'Unpin' : 'Pin'}</button>
                                   <button onClick={() => { toggleSave(m); setOpenMessageMenu(null) }} className="px-3 py-1.5 text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-hover)] transition-all rounded-2xl"><Star className="w-3 h-3" /> {hasS ? 'Unsave' : 'Save'}</button>
                                   <button onClick={() => { startForward(m); setOpenMessageMenu(null) }} className="px-3 py-1.5 text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-hover)] transition-all rounded-2xl"><Forward className="w-3 h-3" /> Forward</button>
                                   {mine && !deleted && m.kind === 'text' && <button onClick={() => { setEditing({ messageId: m.id, text: m.text }); setText(m.text); setOpenMessageMenu(null) }} className="px-3 py-1.5 text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-hover)] transition-all rounded-2xl"><Edit3 className="w-3 h-3" /> Edit</button>}
                                   {mine && <button onClick={() => deleteMsg(m)} className="px-3 py-1.5 text-xs font-medium flex items-center gap-2 hover:bg-red-500/10 text-red-500 transition-all rounded-2xl"><Trash2 className="w-3 h-3" /> Delete</button>}
                                </div>
                                )}
                             </div>
                          </>
                       )}
                    </div>
                  </div>

                  {showReactionPicker === m.id && (
                     <div ref={reactionPickerRef} className={`absolute mt-2 z-50 flex flex-wrap gap-1 p-2 bg-[var(--bg-elevated)] backdrop-blur border border-[var(--border)] rounded-3xl shadow-2xl transition-all pop-in ${mine ? 'right-2' : 'left-2'}`}>
                        {QUICK_REACTIONS.map(e => (
                          <button key={e} onClick={() => toggleReaction(m, e)} className="w-9 h-9 flex items-center justify-center text-xl hover:bg-white/10 rounded-2xl hover:scale-125 transition-transform cursor-pointer">{e}</button>
                        ))}
                     </div>
                  )}

                  {m.reactions?.length > 0 && (
                     <div className={`flex flex-wrap gap-1 mt-1.5 ${mine ? 'justify-end' : 'justify-start'}`}>
                        {Object.entries(m.reactions.reduce((acc, r) => { acc[r.emoji] = (acc[r.emoji] || 0) + 1; return acc }, {})).map(([emoji, count]) => (
                           <button key={emoji} onClick={() => toggleReaction(m, emoji)} className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 ${m.reactions.some(r => r.userId === user?.id) ? 'bg-[var(--accent-light)] border-[var(--accent)] text-[var(--accent)]' : 'bg-[var(--bg-elevated)] border-[var(--border)] hover:border-[var(--border-active)]'}`}>
                              <span>{emoji}</span>
                              <span className="opacity-60">{count}</span>
                           </button>
                        ))}
                     </div>
                  )}
                </div>
              )
            })}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Input */}
        <div className="flex-shrink-0 px-3 sm:px-4 md:px-6 pb-4 md:pb-6 pt-2 bg-[var(--bg-base)]">
          {typingUsers.length > 0 && (
             <div className="flex items-center gap-3 px-2 py-2 text-xs font-medium text-[var(--text-muted)] italic">
                <TypingIndicator /> {typingUsers.join(', ')} is typing...
             </div>
          )}

          <div className="relative glass rounded-[32px] border border-[var(--border)] shadow-2xl transition-all focus-within:border-[var(--accent)] focus-within:ring-4 focus-within:ring-[var(--accent-glow)]">
            {(replyingTo || editing) && (
               <div className="px-6 py-3 border-b border-[var(--border)] bg-[var(--input-bg)] flex items-center justify-between rounded-t-[32px]">
                  <div className="min-w-0">
                     <div className="text-xs font-semibold text-[var(--accent)] tracking-wide flex items-center gap-2">
                        {editing ? <><Edit3 className="w-3 h-3" /> Editing message</> : <><Reply className="w-3 h-3" /> Replying to {displayNameForMessage(replyingTo)}</>}
                     </div>
                     <div className="text-xs font-medium opacity-60 truncate mt-1">
                        {editing ? editing.text : (replyingTo?.kind === 'file' ? `[File] ${replyingTo.file.name}` : replyingTo?.text)}
                     </div>
                  </div>
                  <button onClick={() => { setReplyingTo(null); setEditing(null); setText('') }} className="w-8 h-8 rounded-full hover:bg-[var(--bg-hover)] flex items-center justify-center transition-all cursor-pointer"><X className="w-4 h-4" /></button>
               </div>
            )}

            <form onSubmit={sendMessage} className="p-2 flex items-center gap-1.5 md:gap-2">
               <div ref={emojiRootRef} className="relative">
                  <button type="button" onClick={() => setShowEmoji(prev => !prev)} className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${showEmoji ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--bg-hover)]'}`} aria-label="Open emoji picker"><Smile className="w-5 h-5" /></button>
                  {showEmoji && <EmojiPicker onPick={e => setText(t => t + e)} onClose={() => setShowEmoji(false)} pickerRef={emojiPickerRef} />}
               </div>
               
               <button type="button" onClick={() => fileRef.current?.click()} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all text-[var(--text-muted)] cursor-pointer" aria-label="Attach file"><Paperclip className="w-5 h-5" /></button>
               <input ref={fileRef} type="file" className="hidden" onChange={onPickFile} />
               
               <button type="button" onClick={() => setShowPollModal(true)} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)] transition-all text-[var(--text-muted)] cursor-pointer" aria-label="Create poll"><BarChart2 className="w-5 h-5" /></button>
               
               <input value={text} onChange={e => onTyping(e.target.value)}
                      placeholder={editing ? "Save changes..." : "Type your message... use @ to mention"}
                      className="flex-1 bg-transparent border-none outline-none px-4 py-2 font-medium text-sm" />
               
               <button type="submit" disabled={!text.trim()} className="w-11 h-11 rounded-full bg-[var(--accent)] text-white flex items-center justify-center disabled:opacity-20 shadow-xl hover:bg-[var(--accent-hover)] hover:scale-105 active:scale-95 transition-all cursor-pointer" aria-label="Send message">
                  <Send className="w-5 h-5" />
               </button>
            </form>
          </div>
        </div>

      </main>

      {/* Modals */}
      <Modal open={dmOpen} title="New conversation" onClose={() => setDmOpen(false)}>
         <div className="space-y-4">
            <div className="relative">
               <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-30" />
               <input value={contactsQuery} onChange={onSearchContacts} autoFocus
                      placeholder="Search users by name..."
                      className="w-full h-12 bg-[var(--input-bg)] rounded-2xl pl-12 pr-4 text-sm font-bold border border-[var(--border)] focus:border-[var(--accent)] transition-all outline-none" />
            </div>
            <div className="max-h-[min(300px,50vh)] overflow-y-auto overscroll-contain pr-2 space-y-1 custom-scrollbar [scrollbar-gutter:stable]">
               {contacts.map(c => (
                  <button key={c.id} onClick={() => createDmWith(c.username)} 
                          className="w-full p-3 rounded-2xl flex items-center gap-4 hover:bg-[var(--bg-hover)] transition-all cursor-pointer text-left">
                     <Avatar name={c.username} size="sm" />
                     <div className="flex-1 min-w-0">
                        <div className="text-sm font-black">{c.username}</div>
                        <div className="text-xs font-medium opacity-40">Ready to chat</div>
                     </div>
                  </button>
               ))}
               {!contacts.length && <div className="text-center py-10 opacity-40 font-medium text-sm italic">No users found</div>}
            </div>
         </div>
      </Modal>

      <Modal open={groupOpen} title="Create new group" onClose={() => setGroupOpen(false)}>
         <GroupModalContent
            contacts={contacts}
            contactsQuery={contactsQuery}
            onSearchContacts={onSearchContacts}
            selected={selected}
            setSelected={setSelected}
            createGroupNow={createGroupNow}
         />
      </Modal>

      <Modal open={showGroupInfo && active?.type === 'group'} title={active?.name || 'Group info'} onClose={() => setShowGroupInfo(false)}>
        <GroupInfoModalContent
          group={active}
          meId={user?.id}
          presence={presence}
          avatarByUserId={avatarByUserId}
          contacts={contacts}
          contactsQuery={contactsQuery}
          onSearchContacts={onSearchContacts}
          groupPfpRef={groupPfpRef}
          onPickGroupPfp={onPickGroupPfp}
          onAvatarClick={handleAvatarActivate}
          onRenameGroup={renameGroup}
          onAddMember={addGroupMember}
          onRemoveMember={removeGroupMember}
          onMakeAdmin={makeGroupAdmin}
          onRemoveAdmin={removeGroupAdmin}
          onCallMember={(member, callType) => {
            setShowGroupInfo(false)
            startGroupMemberCall(member, callType)
          }}
        />
      </Modal>

      <Modal
        open={showGroupCallPicker && active?.type === 'group'}
        title={groupCallType === 'video' ? 'Video call member' : 'Voice call member'}
        onClose={() => setShowGroupCallPicker(false)}
      >
        <GroupCallPickerContent
          members={groupCallMembers}
          callType={groupCallType}
          presence={presence}
          avatarByUserId={avatarByUserId}
          onCall={startGroupMemberCall}
        />
      </Modal>

      <Modal open={forwardOpen} title="Forward message" onClose={() => setForwardOpen(false)}>
         <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[var(--input-bg)] border border-[var(--border)] flex items-center gap-4">
               {forwarding?.kind === 'file' ? <Paperclip className="w-6 h-6 text-[var(--accent)]" /> : <div className="text-2xl font-black opacity-20">"</div>}
               <div className="text-xs font-medium italic opacity-60 line-clamp-1">{forwarding?.kind === 'file' ? forwarding.file.name : forwarding?.text}</div>
            </div>
            <div className="text-xs font-semibold opacity-50 tracking-wide pl-2">Send to</div>
            <div className="max-h-[300px] overflow-y-auto pr-2 space-y-1 custom-scrollbar">
               {conversations.map(c => (
                  <button key={c.id} onClick={() => forwardTo(c.id)} className="w-full p-4 rounded-2xl flex items-center gap-3 hover:bg-[var(--bg-hover)] transition-all cursor-pointer text-left">
                     <Avatar name={conversationTitle(c, user?.id)} size="sm" />
                     <div className="text-sm font-medium truncate">{conversationTitle(c, user?.id)}</div>
                  </button>
               ))}
            </div>
         </div>
      </Modal>

      <Modal open={showPinnedModal} title="Pinned messages" onClose={() => setShowPinnedModal(false)}>
         <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
            {activePinned.map(m => (
               <div key={m.id} className="p-4 rounded-3xl bg-[var(--bg-elevated)] border border-[var(--border)] group relative">
                  <div className="flex items-center justify-between gap-3 mb-2">
                     <div className="flex items-center gap-2">
                        <Avatar name={m.senderUsername} size="sm" />
                        <span className="text-xs font-semibold text-[var(--accent)]">{m.senderUsername}</span>
                     </div>
                     <button onClick={() => togglePin(m)} className="text-red-400 p-1 hover:bg-red-400/10 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                  <button type="button" className="text-left text-sm font-medium cursor-pointer hover:underline" onClick={() => { setActiveId(m.conversationId); setShowPinnedModal(false) }}>
                     {m.kind === 'file' ? `[File] ${m.file.name}` : m.text}
                  </button>
               </div>
            ))}
            {!activePinned.length && <div className="text-center py-20 opacity-40 font-medium text-sm italic">No pins yet</div>}
         </div>
      </Modal>

      <Modal open={showPollModal} title="Create poll" onClose={() => setShowPollModal(false)}>
         <PollModalContent onSend={sendPoll} />
      </Modal>

      <Modal open={showSettings} title="Preferences" onClose={() => setShowSettings(false)}>
         <div className="space-y-8">
            <section className="space-y-3">
               <div className="text-xs font-semibold tracking-wide opacity-50 pl-1">Interface appearance</div>
               <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => setTheme('dark')} className={`h-16 rounded-3xl flex items-center justify-center gap-3 border transition-all ${theme === 'dark' ? 'border-[var(--accent)] bg-[var(--accent-light)]' : 'border-[var(--border)] bg-[var(--input-bg)]'}`}>
                     <Moon className="w-5 h-5 text-[var(--accent)]" /> <span className="text-sm font-semibold">Dark</span>
                  </button>
                  <button onClick={() => setTheme('light')} className={`h-16 rounded-3xl flex items-center justify-center gap-3 border transition-all ${theme === 'light' ? 'border-[var(--accent)] bg-[var(--accent-light)]' : 'border-[var(--border)] bg-[var(--input-bg)]'}`}>
                     <Sun className="w-5 h-5 text-amber-400" /> <span className="text-sm font-semibold">Light</span>
                  </button>
               </div>
            </section>

            <section className="space-y-3">
               <div className="text-xs font-semibold tracking-wide opacity-50 pl-1">Wallpaper</div>
               <div className="grid grid-cols-3 gap-2">
                  {WALLPAPERS.map(w => (
                     <button key={w} onClick={() => setWallpaper(w)} className={`h-12 rounded-2xl text-xs font-medium capitalize border transition-all ${wallpaper === w ? 'border-[var(--accent)] bg-[var(--accent-light)]' : 'border-[var(--border)] bg-[var(--input-bg)]'}`}>
                        {w}
                     </button>
                  ))}
               </div>
            </section>
            
            <div className="p-6 rounded-3xl bg-[var(--accent-light)] border border-[var(--accent-glow)]">
               <div className="flex items-center gap-3 mb-2">
                  <Info className="w-4 h-4 text-[var(--accent)]" />
                  <span className="text-xs font-semibold tracking-wide">About version</span>
               </div>
               <p className="text-xs font-medium opacity-60">Enterprise v4.6.0 stable. Optimized for core messaging and real-time collaboration. E2E encryption active.</p>
            </div>
         </div>
      </Modal>

      {/* â”€â”€ Status Viewer â”€â”€ */}
      {showStatusViewer && statusGroups.length > 0 && (
        <StatusViewer
          groups={statusGroups}
          myId={user?.id}
          initialGroup={statusViewerGroup}
          onClose={() => setShowStatusViewer(false)}
          onView={viewStatus}
          onDelete={async (id) => { await deleteStatus(id); setShowStatusViewer(false) }}
        />
      )}

      {/* â”€â”€ Status Creator â”€â”€ */}
      {showStatusCreator && (
        <StatusCreator
          api={api}
          onClose={() => setShowStatusCreator(false)}
          onPost={postStatus}
        />
      )}

      {/* â”€â”€ Active Call â”€â”€ */}
      {activeCall && (
        <CallModal
          call={activeCall}
          socket={socketRef.current}
          onClose={() => setActiveCall(null)}
        />
      )}

      {/* â”€â”€ Incoming Call Banner â”€â”€ */}
      {incomingCall && !activeCall && (
        <IncomingCallBanner
          call={incomingCall}
          onAccept={acceptIncomingCall}
          onReject={rejectIncomingCall}
        />
      )}

      {/* â”€â”€ Profile picture preview â”€â”€ */}
      {avatarPreview && (
        <div
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm p-4"
          onClick={() => setAvatarPreview(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${avatarPreview.name} profile picture`}
        >
          <div
            className="relative w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setAvatarPreview(null)}
              className="absolute -top-12 right-0 w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all"
              aria-label="Close profile picture"
            >
              <X className="w-5 h-5" />
            </button>
            {avatarPreview.src ? (
              <img
                src={avatarImageUrl(avatarPreview.src)}
                alt={avatarPreview.name}
                className="w-full max-h-[75vh] rounded-3xl shadow-2xl object-contain bg-black/20"
              />
            ) : (
              <div
                className={`${avatarClass(avatarPreview.name)} w-56 h-56 sm:w-64 sm:h-64 mx-auto rounded-3xl flex items-center justify-center text-5xl sm:text-6xl font-bold text-white shadow-2xl`}
                aria-hidden
              >
                {avatarInitials(avatarPreview.name)}
              </div>
            )}
            <p className="text-center text-white font-semibold mt-4">{avatarPreview.name}</p>
            {!avatarPreview.src && (
              <p className="text-center text-white/50 text-xs mt-1">No profile photo set</p>
            )}
          </div>
        </div>
      )}

    </div>
  )
}
