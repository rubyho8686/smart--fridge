import { Peer, DataConnection } from 'peerjs';
import { FoodItem, SyncMessage } from '../types';

type SyncCallback = (items: FoodItem[], remoteUid?: string) => void;
type ConnectionCallback = (connectedUids: string[]) => void;

class SyncManager {
  private peer: Peer | null = null;
  private myUid: string = '';
  private connections: Map<string, DataConnection> = new Map();
  private broadcastChannel: BroadcastChannel | null = null;
  private onSyncCallbacks: Set<SyncCallback> = new Set();
  private onConnectionCallbacks: Set<ConnectionCallback> = new Set();
  private isInitialized = false;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private cachedItems: FoodItem[] = [];

  constructor() {
    // Generate or restore 6-digit numeric UID
    const savedUid = localStorage.getItem('smart_fridge_my_uid');
    if (savedUid && /^\d{6}$/.test(savedUid)) {
      this.myUid = savedUid;
    } else {
      this.myUid = Math.floor(100000 + Math.random() * 900000).toString();
      localStorage.setItem('smart_fridge_my_uid', this.myUid);
    }

    // Setup BroadcastChannel for multi-tab sync
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel('smart_fridge_sync_channel');
        this.broadcastChannel.onmessage = (event) => {
          const data = event.data as SyncMessage;
          if (data && data.payload && data.payload.senderUid !== this.myUid) {
            this.notifySync(data.payload.items, data.payload.senderUid);
          }
        };
      } catch {
        // BroadcastChannel unavailable
      }
    }

    // Storage event listener fallback
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === 'smart_fridge_items_storage' && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue);
            this.notifySync(parsed);
          } catch {
            // ignore
          }
        }
      });
    }
  }

  public getMyUid(): string {
    return this.myUid;
  }

  public setMyUid(newUid: string): void {
    if (/^\d{6}$/.test(newUid)) {
      this.myUid = newUid;
      localStorage.setItem('smart_fridge_my_uid', newUid);
      this.reconnectPeer();
    }
  }

  public initPeer(initialItems: FoodItem[]): void {
    this.cachedItems = initialItems;
    if (this.isInitialized && this.peer && !this.peer.destroyed) return;
    this.isInitialized = true;

    try {
      // Peer ID prefix to avoid collision on public peer server
      const peerId = `fridge_app_${this.myUid}`;
      this.peer = new Peer(peerId, {
        debug: 0, // Suppress verbose console spam
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' },
          ],
        },
      });

      this.peer.on('open', () => {
        // Automatically check if there was a previously connected family UID
        const savedPeerUid = localStorage.getItem('smart_fridge_target_uid');
        if (savedPeerUid && savedPeerUid !== this.myUid) {
          this.connectToPeer(savedPeerUid, this.cachedItems);
        }
        this.startHeartbeat();
      });

      this.peer.on('connection', (conn) => {
        this.handleIncomingConnection(conn, this.cachedItems);
      });

      // Handle server disconnection gracefully
      this.peer.on('disconnected', () => {
        this.scheduleAutoReconnect();
      });

      this.peer.on('close', () => {
        this.stopHeartbeat();
      });

      this.peer.on('error', (err: unknown) => {
        const errorObj = err as { type?: string; message?: string };
        // If lost connection or disconnected, attempt soft reconnect without bubbling error
        if (
          errorObj?.type === 'disconnected' ||
          errorObj?.type === 'server-error' ||
          errorObj?.type === 'network' ||
          errorObj?.message?.includes('Lost connection') ||
          errorObj?.message?.includes('Could not connect')
        ) {
          this.scheduleAutoReconnect();
        } else if (errorObj?.type === 'unavailable-id') {
          // ID in use, assign new 6-digit ID
          this.myUid = Math.floor(100000 + Math.random() * 900000).toString();
          localStorage.setItem('smart_fridge_my_uid', this.myUid);
          this.reconnectPeer();
        }
      });
    } catch {
      // Ignore peer init network errors
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    // Subtle ping every 25s to keep WebSocket signalling alive
    this.heartbeatTimer = setInterval(() => {
      if (this.peer && !this.peer.destroyed && !this.peer.disconnected) {
        try {
          // Keep-alive ping
          const socket = (this.peer as unknown as { socket?: { send: (data: unknown) => void } }).socket;
          if (socket && typeof socket.send === 'function') {
            socket.send({ type: 'HEARTBEAT' });
          }
        } catch {
          // ignore
        }
      }
    }, 25000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleAutoReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          // Reconnection failed, fallback to full re-init if needed
        }
      }
    }, 3000);
  }

  private reconnectPeer(): void {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.isInitialized = false;
    this.connections.clear();
    this.notifyConnections();
    this.initPeer(this.cachedItems);
  }

  private handleIncomingConnection(conn: DataConnection, currentItems: FoodItem[]) {
    const rawId = conn.peer.replace('fridge_app_', '');
    
    conn.on('open', () => {
      this.connections.set(rawId, conn);
      this.notifyConnections();
      // Send current state
      this.sendToConn(conn, {
        type: 'SYNC_FULL_STATE',
        payload: {
          items: currentItems,
          timestamp: Date.now(),
          senderUid: this.myUid,
        },
      });
    });

    conn.on('data', (data) => {
      this.handleIncomingData(data as SyncMessage, rawId);
    });

    conn.on('close', () => {
      this.connections.delete(rawId);
      this.notifyConnections();
    });

    conn.on('error', () => {
      this.connections.delete(rawId);
      this.notifyConnections();
    });
  }

  public connectToPeer(targetNumericUid: string, currentItems: FoodItem[]): Promise<boolean> {
    this.cachedItems = currentItems;
    return new Promise((resolve) => {
      const cleanUid = targetNumericUid.trim();
      if (!cleanUid || cleanUid === this.myUid) {
        resolve(false);
        return;
      }

      localStorage.setItem('smart_fridge_target_uid', cleanUid);

      if (!this.peer || this.peer.disconnected || this.peer.destroyed) {
        this.initPeer(currentItems);
      }

      if (!this.peer) {
        resolve(false);
        return;
      }

      const targetPeerId = `fridge_app_${cleanUid}`;
      try {
        const conn = this.peer.connect(targetPeerId, { reliable: true });
        
        conn.on('open', () => {
          this.connections.set(cleanUid, conn);
          this.notifyConnections();
          // Send full current state
          this.sendToConn(conn, {
            type: 'SYNC_FULL_STATE',
            payload: {
              items: currentItems,
              timestamp: Date.now(),
              senderUid: this.myUid,
            },
          });
          resolve(true);
        });

        conn.on('data', (data) => {
          this.handleIncomingData(data as SyncMessage, cleanUid);
        });

        conn.on('close', () => {
          this.connections.delete(cleanUid);
          this.notifyConnections();
        });

        conn.on('error', () => {
          resolve(false);
        });

        // Timeout fallback
        setTimeout(() => {
          if (this.connections.has(cleanUid)) {
            resolve(true);
          } else {
            resolve(false);
          }
        }, 4000);
      } catch {
        resolve(false);
      }
    });
  }

  private handleIncomingData(message: SyncMessage, senderUid: string) {
    if (!message || !message.payload) return;
    if (message.payload.items && Array.isArray(message.payload.items)) {
      this.notifySync(message.payload.items, senderUid);
    }
  }

  private sendToConn(conn: DataConnection, msg: SyncMessage) {
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Send error
      }
    }
  }

  public broadcastItems(items: FoodItem[]) {
    this.cachedItems = items;
    // 1. LocalStorage storage update
    try {
      localStorage.setItem('smart_fridge_items_storage', JSON.stringify(items));
    } catch {
      // ignore
    }

    const msg: SyncMessage = {
      type: 'SYNC_FULL_STATE',
      payload: {
        items,
        timestamp: Date.now(),
        senderUid: this.myUid,
      },
    };

    // 2. BroadcastChannel
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(msg);
      } catch {
        // ignore
      }
    }

    // 3. PeerJS connections
    this.connections.forEach((conn) => {
      this.sendToConn(conn, msg);
    });
  }

  public getConnectedUids(): string[] {
    return Array.from(this.connections.keys());
  }

  public subscribeSync(callback: SyncCallback): () => void {
    this.onSyncCallbacks.add(callback);
    return () => this.onSyncCallbacks.delete(callback);
  }

  public subscribeConnections(callback: ConnectionCallback): () => void {
    this.onConnectionCallbacks.add(callback);
    callback(this.getConnectedUids());
    return () => this.onConnectionCallbacks.delete(callback);
  }

  private notifySync(items: FoodItem[], remoteUid?: string) {
    this.onSyncCallbacks.forEach((cb) => cb(items, remoteUid));
  }

  private notifyConnections() {
    const list = this.getConnectedUids();
    this.onConnectionCallbacks.forEach((cb) => cb(list));
  }
}

export const syncManager = new SyncManager();
