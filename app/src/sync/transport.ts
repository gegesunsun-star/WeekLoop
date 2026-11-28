// LAN sync transport over WebRTC DataChannel with manual SDP exchange (PRD §9.4, D07 P1).
// Browser-only (RTCPeerConnection); pairing UI copies offer/answer SDP between two devices.
import { buildSyncBundle, mergeIntoLocal } from './engine';

let pc: RTCPeerConnection | null = null;
let dc: RTCDataChannel | null = null;

export type SyncMessage = (msg: string) => void;

function makePeer(): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: [] }); // same LAN, no STUN needed
}

function waitIceComplete(p: RTCPeerConnection): Promise<void> {
  if (p.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      if (p.iceGatheringState === 'complete') {
        p.removeEventListener('icegatheringstatechange', done);
        resolve();
      }
    };
    p.addEventListener('icegatheringstatechange', done);
    setTimeout(resolve, 4000); // safety timeout
  });
}

function setupDataChannel(channel: RTCDataChannel, onMessage?: SyncMessage): void {
  channel.onopen = async () => {
    onMessage?.('已连接，正在同步…');
    try {
      const bundle = await buildSyncBundle();
      channel.send(JSON.stringify({ type: 'bundle', payload: bundle }));
    } catch (e) {
      onMessage?.('发送失败：' + String(e));
    }
  };
  channel.onmessage = async (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.type === 'bundle') {
        const result = await mergeIntoLocal(msg.payload);
        onMessage?.(`同步完成：合并 ${result.imported} 条任务，冲突 ${result.conflicts} 个`);
        const back = await buildSyncBundle();
        channel.send(JSON.stringify({ type: 'bundle', payload: back }));
      }
    } catch (err) {
      onMessage?.('接收失败：' + String(err));
    }
  };
}

export async function createOffer(onMessage?: SyncMessage): Promise<string> {
  pc = makePeer();
  dc = pc.createDataChannel('sync');
  setupDataChannel(dc, onMessage);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitIceComplete(pc);
  return JSON.stringify(pc.localDescription);
}

export async function acceptOffer(offerJson: string, onMessage?: SyncMessage): Promise<string> {
  pc = makePeer();
  pc.ondatachannel = (e) => {
    dc = e.channel;
    setupDataChannel(dc, onMessage);
  };
  await pc.setRemoteDescription(JSON.parse(offerJson));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await waitIceComplete(pc);
  return JSON.stringify(pc.localDescription);
}

export async function completeOffer(answerJson: string): Promise<void> {
  if (!pc) throw new Error('尚未发起配对');
  await pc.setRemoteDescription(JSON.parse(answerJson));
}

export function closeSync(): void {
  try { dc?.close(); } catch { /* noop */ }
  try { pc?.close(); } catch { /* noop */ }
  pc = null;
  dc = null;
}
