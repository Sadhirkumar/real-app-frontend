import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Phone, PhoneOff, Video, VideoOff, Mic, MicOff,
  Monitor, MonitorOff, PhoneIncoming, Users
} from 'lucide-react'
import { playDialTone, playRingTone, playConnectedSound, playEndSound } from '../lib/callSounds'

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

function initials(name) {
  return (name || '?').slice(0, 2).toUpperCase()
}

function RemoteTile({ participant, stream, isVideo }) {
  return (
    <div className="relative min-h-36 bg-black rounded-2xl overflow-hidden flex items-center justify-center border border-white/10">
      {isVideo && stream ? (
        <video
          autoPlay
          playsInline
          className="w-full h-full object-cover"
          ref={(node) => {
            if (node && node.srcObject !== stream) node.srcObject = stream
          }}
        />
      ) : (
        <div className="flex flex-col items-center gap-3">
          {!isVideo && stream && (
            <video
              autoPlay
              playsInline
              className="hidden"
              ref={(node) => {
                if (node && node.srcObject !== stream) node.srcObject = stream
              }}
            />
          )}
          <div className="w-16 h-16 rounded-3xl bg-[var(--accent)] flex items-center justify-center text-white text-xl font-bold">
            {initials(participant?.username)}
          </div>
          <div className="text-sm font-semibold text-white/80">{participant?.username || 'Participant'}</div>
        </div>
      )}
      <div className="absolute left-3 bottom-3 px-2.5 py-1 rounded-full bg-black/50 text-white text-[11px] font-semibold">
        {participant?.username || 'Participant'}
      </div>
    </div>
  )
}

export function CallModal({ call, socket, onClose }) {
  const isGroup = !!call.isGroup
  const isVideo = call.callType === 'video'
  const [status, setStatus] = useState(call.type === 'incoming' ? 'ringing' : 'calling')
  const [muted, setMuted] = useState(false)
  const [videoOff, setVideoOff] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [participants, setParticipants] = useState([])
  const [remoteStreams, setRemoteStreams] = useState({})

  const pcRef = useRef(null)
  const pcsRef = useRef(new Map())
  const localStreamRef = useRef(null)
  const screenStreamRef = useRef(null)
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const soundStopRef = useRef(null)
  const connectedAtRef = useRef(null)
  const closeTimerRef = useRef(null)

  const stopSound = useCallback(() => {
    soundStopRef.current?.()
    soundStopRef.current = null
  }, [])

  const cleanup = useCallback(() => {
    pcRef.current?.close()
    pcRef.current = null
    pcsRef.current.forEach(({ pc }) => pc.close())
    pcsRef.current.clear()
    localStreamRef.current?.getTracks().forEach(t => t.stop())
    localStreamRef.current = null
    screenStreamRef.current?.getTracks().forEach(t => t.stop())
    screenStreamRef.current = null
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
  }, [])

  const markConnected = useCallback(() => {
    stopSound()
    playConnectedSound()
    if (!connectedAtRef.current) connectedAtRef.current = Date.now()
    setStatus('connected')
  }, [stopSound])

  const getLocalStream = useCallback(async () => {
    if (localStreamRef.current) return localStreamRef.current
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo })
    localStreamRef.current = stream
    if (localVideoRef.current) localVideoRef.current.srcObject = stream
    return stream
  }, [isVideo])

  const createDirectPc = useCallback((localStream) => {
    const pc = new RTCPeerConnection(ICE_SERVERS)
    pcRef.current = pc
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream))

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit('call:ice', { to: call.peerId, candidate })
    }
    pc.ontrack = ({ streams }) => {
      if (remoteVideoRef.current && streams[0]) remoteVideoRef.current.srcObject = streams[0]
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') markConnected()
      if (['failed', 'closed'].includes(pc.connectionState)) {
        stopSound()
        playEndSound()
        setStatus('ended')
        closeTimerRef.current = setTimeout(onClose, 1500)
      }
    }
    return pc
  }, [call.peerId, socket, markConnected, stopSound, onClose])

  const createGroupPc = useCallback(async (peer) => {
    const peerId = String(peer.id || peer.userId)
    if (!peerId) return null
    const existing = pcsRef.current.get(peerId)
    if (existing) return existing.pc

    const stream = await getLocalStream()
    const pc = new RTCPeerConnection(ICE_SERVERS)
    pcsRef.current.set(peerId, { pc, participant: { id: peerId, username: peer.username || 'Participant' } })
    setParticipants(prev => prev.some(p => p.id === peerId) ? prev : [...prev, { id: peerId, username: peer.username || 'Participant' }])

    stream.getTracks().forEach(t => pc.addTrack(t, stream))
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('call:group-signal', { conversationId: call.conversationId, to: peerId, candidate })
      }
    }
    pc.ontrack = ({ streams }) => {
      if (streams[0]) {
        setRemoteStreams(prev => ({ ...prev, [peerId]: streams[0] }))
      }
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') markConnected()
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        setRemoteStreams(prev => {
          const next = { ...prev }
          delete next[peerId]
          return next
        })
      }
    }
    return pc
  }, [call.conversationId, getLocalStream, markConnected, socket])

  const startGroupSession = useCallback(async () => {
    setStatus(call.type === 'incoming' ? 'connecting' : 'calling')
    try {
      await getLocalStream()
      socket.emit('call:group-join', {
        conversationId: call.conversationId,
        callType: call.callType,
        start: call.type === 'outgoing',
      }, (ack) => {
        if (!ack?.ok) {
          setStatus('ended')
          closeTimerRef.current = setTimeout(onClose, 1500)
        }
      })
      if (call.type === 'outgoing') soundStopRef.current = playDialTone()
      else markConnected()
    } catch {
      setStatus('ended')
      closeTimerRef.current = setTimeout(onClose, 1500)
    }
  }, [call, getLocalStream, markConnected, onClose, socket])

  useEffect(() => {
    if (call.type !== 'outgoing') return
    if (isGroup) {
      queueMicrotask(() => startGroupSession())
      return
    }
    let alive = true
    async function startDirectCall() {
      try {
        const stream = await getLocalStream()
        if (!alive) return
        const pc = createDirectPc(stream)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socket.emit('call:offer', { to: call.peerId, offer, callType: call.callType, conversationId: call.conversationId })
        soundStopRef.current = playDialTone()
      } catch {
        if (alive) {
          stopSound()
          setStatus('ended')
          closeTimerRef.current = setTimeout(onClose, 1500)
        }
      }
    }
    startDirectCall()
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const answerCall = useCallback(async () => {
    if (isGroup) {
      await startGroupSession()
      return
    }
    setStatus('connecting')
    try {
      const stream = await getLocalStream()
      const pc = createDirectPc(stream)
      await pc.setRemoteDescription(new RTCSessionDescription(call.offer))
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      socket.emit('call:answer', { to: call.peerId, answer })
    } catch {
      setStatus('ended')
      closeTimerRef.current = setTimeout(onClose, 1500)
    }
  }, [call, createDirectPc, getLocalStream, isGroup, socket, onClose, startGroupSession])

  useEffect(() => {
    if (!socket) return

    function onAnswered({ answer }) {
      if (!pcRef.current) return
      pcRef.current.setRemoteDescription(new RTCSessionDescription(answer)).catch(() => {})
    }
    function onIce({ candidate }) {
      if (!pcRef.current || !candidate) return
      pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }
    function onGroupUsers({ conversationId, users }) {
      if (conversationId !== call.conversationId) return
      ;(users || []).forEach(async (peer) => {
        const pc = await createGroupPc(peer)
        if (!pc) return
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socket.emit('call:group-signal', { conversationId, to: peer.id, description: pc.localDescription })
      })
    }
    function onGroupJoined({ conversationId, user }) {
      if (conversationId !== call.conversationId || !user?.id) return
      setParticipants(prev => prev.some(p => p.id === user.id) ? prev : [...prev, user])
      if (status === 'calling') markConnected()
    }
    async function onGroupSignal({ conversationId, from, fromUsername, description, candidate }) {
      if (conversationId !== call.conversationId || !from) return
      const pc = await createGroupPc({ id: from, username: fromUsername })
      if (!pc) return
      if (description) {
        await pc.setRemoteDescription(new RTCSessionDescription(description))
        if (description.type === 'offer') {
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          socket.emit('call:group-signal', { conversationId, to: from, description: pc.localDescription })
        }
      }
      if (candidate) pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }
    function onGroupLeft({ conversationId, userId }) {
      if (conversationId !== call.conversationId || !userId) return
      const entry = pcsRef.current.get(userId)
      entry?.pc.close()
      pcsRef.current.delete(userId)
      setParticipants(prev => prev.filter(p => p.id !== userId))
      setRemoteStreams(prev => {
        const next = { ...prev }
        delete next[userId]
        return next
      })
    }
    function onEnded() {
      stopSound()
      playEndSound()
      setStatus('ended')
      closeTimerRef.current = setTimeout(onClose, 1500)
    }

    socket.on('call:answered', onAnswered)
    socket.on('call:ice', onIce)
    socket.on('call:ended', onEnded)
    socket.on('call:rejected', onEnded)
    socket.on('call:group-users', onGroupUsers)
    socket.on('call:group-user-joined', onGroupJoined)
    socket.on('call:group-signal', onGroupSignal)
    socket.on('call:group-user-left', onGroupLeft)
    socket.on('call:group-ended', onEnded)

    return () => {
      socket.off('call:answered', onAnswered)
      socket.off('call:ice', onIce)
      socket.off('call:ended', onEnded)
      socket.off('call:rejected', onEnded)
      socket.off('call:group-users', onGroupUsers)
      socket.off('call:group-user-joined', onGroupJoined)
      socket.off('call:group-signal', onGroupSignal)
      socket.off('call:group-user-left', onGroupLeft)
      socket.off('call:group-ended', onEnded)
    }
  }, [call.conversationId, createGroupPc, markConnected, socket, status, stopSound, onClose])

  const durationSeconds = () => connectedAtRef.current ? Math.round((Date.now() - connectedAtRef.current) / 1000) : 0

  const hangUp = useCallback(() => {
    if (isGroup) {
      socket.emit('call:group-leave', {
        conversationId: call.conversationId,
        callType: call.callType,
        durationSeconds: durationSeconds(),
      })
    } else {
      socket.emit('call:end', {
        to: call.peerId,
        conversationId: call.conversationId,
        callType: call.callType,
        durationSeconds: durationSeconds(),
      })
    }
    stopSound()
    playEndSound()
    cleanup()
    setStatus('ended')
    closeTimerRef.current = setTimeout(onClose, 500)
  }, [call, cleanup, isGroup, onClose, socket, stopSound])

  const rejectCall = useCallback(() => {
    socket.emit('call:reject', { to: call.peerId || call.from, conversationId: call.conversationId, callType: call.callType })
    stopSound()
    cleanup()
    onClose()
  }, [call, cleanup, onClose, socket, stopSound])

  const replaceVideoTrack = useCallback(async (track) => {
    const directSender = pcRef.current?.getSenders().find(s => s.track?.kind === 'video')
    if (directSender) await directSender.replaceTrack(track)
    await Promise.all([...pcsRef.current.values()].map(({ pc }) => {
      const sender = pc.getSenders().find(s => s.track?.kind === 'video')
      return sender?.replaceTrack(track)
    }))
  }, [])

  const toggleMute = () => {
    const stream = localStreamRef.current
    if (!stream) return
    stream.getAudioTracks().forEach(t => { t.enabled = muted })
    setMuted(m => !m)
  }

  const toggleVideo = () => {
    const stream = localStreamRef.current
    if (!stream) return
    stream.getVideoTracks().forEach(t => { t.enabled = videoOff })
    setVideoOff(v => !v)
  }

  const toggleScreenShare = async () => {
    if (sharing) {
      screenStreamRef.current?.getTracks().forEach(t => t.stop())
      screenStreamRef.current = null
      const camTrack = localStreamRef.current?.getVideoTracks()[0]
      if (camTrack) {
        await replaceVideoTrack(camTrack)
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current
      }
      setSharing(false)
      return
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      screenStreamRef.current = screenStream
      const screenTrack = screenStream.getVideoTracks()[0]
      await replaceVideoTrack(screenTrack)
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = new MediaStream([screenTrack, ...(localStreamRef.current?.getAudioTracks() || [])])
      }
      screenTrack.onended = () => toggleScreenShare()
      setSharing(true)
    } catch {
      // User cancelled screen sharing.
    }
  }

  useEffect(() => () => {
    if (isGroup && status !== 'ended') {
      socket?.emit('call:group-leave', {
        conversationId: call.conversationId,
        callType: call.callType,
        durationSeconds: durationSeconds(),
      })
    }
    stopSound()
    cleanup()
  }, [cleanup, stopSound]) // eslint-disable-line react-hooks/exhaustive-deps

  const title = isGroup ? (call.groupName || call.peerUsername || 'Group call') : call.peerUsername
  const statusLabel = {
    calling: isGroup ? 'Starting group call...' : 'Calling...',
    ringing: isGroup ? 'Incoming group call' : 'Incoming call',
    connecting: 'Connecting...',
    connected: 'Connected',
    ended: 'Call ended',
  }[status]

  const remoteTiles = useMemo(() => {
    if (!isGroup) return []
    return participants.map(p => ({ participant: p, stream: remoteStreams[p.id] }))
  }, [isGroup, participants, remoteStreams])

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-md p-4">
      <div className={`relative w-full ${isGroup ? 'max-w-5xl' : 'max-w-md'} rounded-3xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border)] shadow-2xl`}>
        {isGroup ? (
          <div className="p-4 bg-black">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 min-h-72">
              {remoteTiles.map(({ participant, stream }) => (
                <RemoteTile key={participant.id} participant={participant} stream={stream} isVideo={isVideo} />
              ))}
              {remoteTiles.length === 0 && (
                <div className="min-h-72 rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-3 text-white/70">
                  <Users className="w-10 h-10" />
                  <div className="text-sm font-semibold">Waiting for members to join</div>
                </div>
              )}
              <div className="relative min-h-36 bg-black rounded-2xl overflow-hidden border border-[var(--accent)]">
                {isVideo ? (
                  <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <div className="w-16 h-16 rounded-3xl bg-[var(--accent)] flex items-center justify-center text-white text-xl font-bold">You</div>
                  </div>
                )}
                <div className="absolute left-3 bottom-3 px-2.5 py-1 rounded-full bg-[var(--accent)] text-white text-[11px] font-semibold">You</div>
              </div>
            </div>
          </div>
        ) : isVideo ? (
          <div className="relative w-full h-72 bg-black flex items-center justify-center">
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
            {status !== 'connected' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                <div className="w-20 h-20 rounded-3xl bg-[var(--accent)] flex items-center justify-center text-white text-2xl font-bold shadow-2xl">
                  {initials(call.peerUsername)}
                </div>
              </div>
            )}
            <div className="absolute bottom-3 right-3 w-24 h-32 rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl bg-black">
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            </div>
          </div>
        ) : (
          <div className="h-48 flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-[var(--accent)]/20 to-transparent">
            <div className="w-20 h-20 rounded-3xl bg-[var(--accent)] flex items-center justify-center text-white text-2xl font-bold shadow-2xl">
              {initials(call.peerUsername)}
            </div>
            <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />
            <video ref={localVideoRef} autoPlay playsInline muted className="hidden" />
          </div>
        )}

        <div className="px-6 py-4 text-center">
          <h3 className="text-lg font-bold">{title}</h3>
          <p className="text-sm text-[var(--text-muted)] font-medium mt-1">
            {isGroup ? `${participants.length + (status === 'connected' ? 1 : 0)} in call` : ''} {statusLabel}
          </p>
        </div>

        <div className="px-6 pb-6 flex items-center justify-center gap-4">
          {status === 'ringing' ? (
            <>
              <button type="button" onClick={rejectCall}
                className="w-14 h-14 rounded-full bg-red-500 flex items-center justify-center text-white shadow-xl hover:bg-red-600 active:scale-95 transition-all cursor-pointer">
                <PhoneOff className="w-6 h-6" />
              </button>
              <button type="button" onClick={answerCall}
                className="w-14 h-14 rounded-full bg-green-500 flex items-center justify-center text-white shadow-xl hover:bg-green-600 active:scale-95 transition-all cursor-pointer">
                {isVideo ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={toggleMute}
                className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer ${muted ? 'bg-red-500/20 text-red-400' : 'bg-[var(--input-bg)] hover:bg-[var(--bg-hover)]'}`}>
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideo && (
                <button type="button" onClick={toggleVideo}
                  className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer ${videoOff ? 'bg-red-500/20 text-red-400' : 'bg-[var(--input-bg)] hover:bg-[var(--bg-hover)]'}`}>
                  {videoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
              )}

              {isVideo && status === 'connected' && (
                <button type="button" onClick={toggleScreenShare}
                  className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer ${sharing ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)] hover:bg-[var(--bg-hover)]'}`}>
                  {sharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
                </button>
              )}

              <button type="button" onClick={hangUp}
                className="w-14 h-14 rounded-full bg-red-500 flex items-center justify-center text-white shadow-xl hover:bg-red-600 active:scale-95 transition-all cursor-pointer">
                <PhoneOff className="w-6 h-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export function IncomingCallBanner({ call, onAccept, onReject }) {
  useEffect(() => {
    const stop = playRingTone()
    return stop
  }, [])

  const name = call.isGroup ? (call.groupName || 'Group call') : call.fromUsername

  return (
    <div className="fixed bottom-6 right-6 z-[150] w-80 rounded-3xl bg-[var(--bg-elevated)] border border-[var(--border)] shadow-2xl p-4 pop-in glass">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent)] flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
          {initials(name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">{name}</div>
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <PhoneIncoming className="w-3 h-3 text-green-400" />
            Incoming {call.isGroup ? 'group ' : ''}{call.callType} call
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onReject}
            className="w-10 h-10 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center hover:bg-red-500/40 transition-all cursor-pointer">
            <PhoneOff className="w-4 h-4" />
          </button>
          <button type="button" onClick={onAccept}
            className="w-10 h-10 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center hover:bg-green-500/40 transition-all cursor-pointer">
            <Phone className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
