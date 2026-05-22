import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Phone, PhoneOff, Video, VideoOff, Mic, MicOff,
  Monitor, MonitorOff, PhoneIncoming
} from 'lucide-react'
import { playDialTone, playRingTone, playConnectedSound, playEndSound } from '../lib/callSounds'

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

// ── CallModal ─────────────────────────────────────────────────────────────────
// Props:
//   call: { type: 'outgoing'|'incoming', peerId, peerUsername, callType: 'video'|'audio', offer? }
//   socket: socket.io instance
//   onClose: () => void
export function CallModal({ call, socket, onClose }) {
  const [status, setStatus] = useState(call.type === 'incoming' ? 'ringing' : 'calling')
  // 'calling' | 'ringing' | 'connected' | 'ended'
  const [muted, setMuted] = useState(false)
  const [videoOff, setVideoOff] = useState(false)
  const [sharing, setSharing] = useState(false)

  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const screenStreamRef = useRef(null)
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const soundStopRef = useRef(null)
  const connectedAtRef = useRef(null)

  // Stop any playing sound
  const stopSound = useCallback(() => {
    soundStopRef.current?.()
    soundStopRef.current = null
  }, [])

  const isVideo = call.callType === 'video'

  // ── Cleanup ──────────────────────────────────────────────────────────────
  const cleanup = useCallback(() => {
    pcRef.current?.close()
    pcRef.current = null
    localStreamRef.current?.getTracks().forEach(t => t.stop())
    localStreamRef.current = null
    screenStreamRef.current?.getTracks().forEach(t => t.stop())
    screenStreamRef.current = null
  }, [])

  // ── Create PeerConnection ────────────────────────────────────────────────
  const createPc = useCallback((localStream) => {
    const pc = new RTCPeerConnection(ICE_SERVERS)
    pcRef.current = pc

    localStream.getTracks().forEach(t => pc.addTrack(t, localStream))

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit('call:ice', { to: call.peerId, candidate })
    }

    pc.ontrack = ({ streams }) => {
      if (remoteVideoRef.current && streams[0]) {
        remoteVideoRef.current.srcObject = streams[0]
      }
    }

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        stopSound()
        playConnectedSound()
        if (!connectedAtRef.current) connectedAtRef.current = Date.now()
        setStatus('connected')
      }
      if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
        stopSound()
        playEndSound()
        setStatus('ended')
        setTimeout(onClose, 1500)
      }
    }

    return pc
  }, [call.peerId, socket, onClose])

  // ── Outgoing call ────────────────────────────────────────────────────────
  useEffect(() => {
    if (call.type !== 'outgoing') return
    let alive = true

    async function startCall() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: isVideo,
        })
        if (!alive) { stream.getTracks().forEach(t => t.stop()); return }
        localStreamRef.current = stream
        if (localVideoRef.current) localVideoRef.current.srcObject = stream

        const pc = createPc(stream)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socket.emit('call:offer', { to: call.peerId, offer, callType: call.callType, conversationId: call.conversationId })
        // Start dial tone
        soundStopRef.current = playDialTone()
      } catch (e) {
        if (alive) { stopSound(); setStatus('ended'); setTimeout(onClose, 1500) }
      }
    }

    startCall()
    return () => { alive = false }
  }, []) // eslint-disable-line

  // ── Incoming call: answer ────────────────────────────────────────────────
  const answerCall = useCallback(async () => {
    setStatus('connecting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo,
      })
      localStreamRef.current = stream
      if (localVideoRef.current) localVideoRef.current.srcObject = stream

      const pc = createPc(stream)
      await pc.setRemoteDescription(new RTCSessionDescription(call.offer))
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      socket.emit('call:answer', { to: call.peerId, answer })
    } catch {
      setStatus('ended')
      setTimeout(onClose, 1500)
    }
  }, [call, createPc, isVideo, socket, onClose])

  // ── Socket events ────────────────────────────────────────────────────────
  useEffect(() => {
    function onAnswered({ answer }) {
      if (!pcRef.current) return
      pcRef.current.setRemoteDescription(new RTCSessionDescription(answer)).catch(() => {})
    }
    function onIce({ candidate }) {
      if (!pcRef.current || !candidate) return
      pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }
    function onEnded() { stopSound(); playEndSound(); setStatus('ended'); setTimeout(onClose, 1500) }
    function onRejected() { stopSound(); playEndSound(); setStatus('ended'); setTimeout(onClose, 1500) }

    socket.on('call:answered', onAnswered)
    socket.on('call:ice', onIce)
    socket.on('call:ended', onEnded)
    socket.on('call:rejected', onRejected)

    return () => {
      socket.off('call:answered', onAnswered)
      socket.off('call:ice', onIce)
      socket.off('call:ended', onEnded)
      socket.off('call:rejected', onRejected)
    }
  }, [socket, onClose])

  // ── Hang up ──────────────────────────────────────────────────────────────
  const hangUp = useCallback(() => {
    const durationSeconds = connectedAtRef.current ? Math.round((Date.now() - connectedAtRef.current) / 1000) : 0
    socket.emit('call:end', {
      to: call.peerId,
      conversationId: call.conversationId,
      callType: call.callType,
      durationSeconds,
    })
    stopSound()
    playEndSound()
    cleanup()
    setStatus('ended')
    setTimeout(onClose, 500)
  }, [socket, call.peerId, call.conversationId, call.callType, cleanup, stopSound, onClose])

  const rejectCall = useCallback(() => {
    socket.emit('call:reject', { to: call.peerId, conversationId: call.conversationId, callType: call.callType })
    stopSound()
    cleanup()
    onClose()
  }, [socket, call.peerId, call.conversationId, call.callType, cleanup, stopSound, onClose])

  // ── Toggle mute ──────────────────────────────────────────────────────────
  const toggleMute = () => {
    const stream = localStreamRef.current
    if (!stream) return
    stream.getAudioTracks().forEach(t => { t.enabled = muted; })
    setMuted(m => !m)
  }

  // ── Toggle video ─────────────────────────────────────────────────────────
  const toggleVideo = () => {
    const stream = localStreamRef.current
    if (!stream) return
    stream.getVideoTracks().forEach(t => { t.enabled = videoOff; })
    setVideoOff(v => !v)
  }

  // ── Screen share ─────────────────────────────────────────────────────────
  const toggleScreenShare = async () => {
    if (!pcRef.current) return
    if (sharing) {
      // Stop screen share, revert to camera
      screenStreamRef.current?.getTracks().forEach(t => t.stop())
      screenStreamRef.current = null
      const camTrack = localStreamRef.current?.getVideoTracks()[0]
      if (camTrack) {
        const sender = pcRef.current.getSenders().find(s => s.track?.kind === 'video')
        sender?.replaceTrack(camTrack)
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current
      }
      setSharing(false)
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
        screenStreamRef.current = screenStream
        const screenTrack = screenStream.getVideoTracks()[0]
        const sender = pcRef.current.getSenders().find(s => s.track?.kind === 'video')
        if (sender) {
          await sender.replaceTrack(screenTrack)
          if (localVideoRef.current) {
            const mixed = new MediaStream([screenTrack, ...(localStreamRef.current?.getAudioTracks() || [])])
            localVideoRef.current.srcObject = mixed
          }
        }
        screenTrack.onended = () => toggleScreenShare()
        setSharing(true)
      } catch {
        // user cancelled or denied
      }
    }
  }

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => () => { stopSound(); cleanup() }, [cleanup, stopSound])

  const statusLabel = {
    calling: 'Calling...',
    ringing: 'Incoming call',
    connecting: 'Connecting...',
    connected: 'Connected',
    ended: 'Call ended',
  }[status]

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border)] shadow-2xl">
        {/* Remote video (full background when connected) */}
        {isVideo && (
          <div className="relative w-full h-72 bg-black flex items-center justify-center">
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
            {status !== 'connected' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                <div className="w-20 h-20 rounded-3xl bg-[var(--accent)] flex items-center justify-center text-white text-2xl font-bold shadow-2xl">
                  {call.peerUsername.slice(0, 2).toUpperCase()}
                </div>
              </div>
            )}
            {/* Local video PiP */}
            <div className="absolute bottom-3 right-3 w-24 h-32 rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl bg-black">
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            </div>
          </div>
        )}

        {/* Audio call UI */}
        {!isVideo && (
          <div className="h-48 flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-[var(--accent)]/20 to-transparent">
            <div className="w-20 h-20 rounded-3xl bg-[var(--accent)] flex items-center justify-center text-white text-2xl font-bold shadow-2xl">
              {call.peerUsername.slice(0, 2).toUpperCase()}
            </div>
            {/* Hidden audio element for audio calls */}
            <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />
            <video ref={localVideoRef} autoPlay playsInline muted className="hidden" />
          </div>
        )}

        {/* Info */}
        <div className="px-6 py-4 text-center">
          <h3 className="text-lg font-bold">{call.peerUsername}</h3>
          <p className="text-sm text-[var(--text-muted)] font-medium mt-1">
            {isVideo ? '📹' : '📞'} {statusLabel}
          </p>
        </div>

        {/* Controls */}
        <div className="px-6 pb-6 flex items-center justify-center gap-4">
          {status === 'ringing' ? (
            // Incoming call controls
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
            // Active call controls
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

// ── Incoming call notification (small banner) ─────────────────────────────────
export function IncomingCallBanner({ call, onAccept, onReject }) {
  useEffect(() => {
    const stop = playRingTone()
    return stop
  }, [])

  return (
    <div className="fixed bottom-6 right-6 z-[150] w-80 rounded-3xl bg-[var(--bg-elevated)] border border-[var(--border)] shadow-2xl p-4 pop-in glass">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent)] flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
          {call.fromUsername.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">{call.fromUsername}</div>
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <PhoneIncoming className="w-3 h-3 text-green-400" />
            Incoming {call.callType} call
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
