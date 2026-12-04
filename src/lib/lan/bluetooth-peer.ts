import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  LAN_PROTOCOL_VERSION,
  parseLanMessage,
  type LanMessage,
} from './lan-message-schema';
import type { LanConnectionState } from './webrtc-peer';

export interface BluetoothDeviceInfo {
  name: string;
  address: string;
  bonded: boolean;
}

export interface BluetoothChessPlugin {
  checkAvailability(): Promise<{ supported: boolean; enabled: boolean }>;
  startHost(options: { playerName: string; makeDiscoverable?: boolean }): Promise<{
    listening: boolean;
    deviceName: string;
  }>;
  scanDevices(): Promise<{
    bonded: BluetoothDeviceInfo[];
    discovering: boolean;
  }>;
  stopScan(): Promise<void>;
  connectToDevice(options: { address: string }): Promise<{
    connected: boolean;
    deviceName: string;
    deviceAddress: string;
  }>;
  sendMessage(options: { data: string }): Promise<void>;
  disconnect(): Promise<void>;
  addListener(
    eventName: 'btDeviceFound',
    listenerFunc: (device: BluetoothDeviceInfo) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'btScanFinished',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'btConnected',
    listenerFunc: (info: { deviceName: string; deviceAddress: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'btMessage',
    listenerFunc: (payload: { data: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'btDisconnected',
    listenerFunc: (info: { reason?: string }) => void
  ): Promise<PluginListenerHandle>;
}

const BluetoothChess = registerPlugin<BluetoothChessPlugin>('BluetoothChess');

export function isNativeAndroidBluetoothSupported(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getBluetoothChessPlugin(): BluetoothChessPlugin {
  return BluetoothChess;
}

/**
 * Pure helper that deduplicates discovered/bonded Bluetooth devices by MAC address,
 * preserves clean display names, and sorts bonded devices first.
 */
export function sortAndFilterBluetoothDevices(
  devices: BluetoothDeviceInfo[]
): BluetoothDeviceInfo[] {
  const byAddress = new Map<string, BluetoothDeviceInfo>();
  for (const d of devices) {
    const addr = (d.address ?? '').trim().toUpperCase();
    if (!addr) continue;
    const name = (d.name ?? '').trim() || 'Android Device';
    const existing = byAddress.get(addr);
    if (!existing) {
      byAddress.set(addr, { name, address: addr, bonded: Boolean(d.bonded) });
    } else {
      byAddress.set(addr, {
        name: existing.name !== 'Android Device' ? existing.name : name,
        address: addr,
        bonded: existing.bonded || Boolean(d.bonded),
      });
    }
  }
  return Array.from(byAddress.values()).sort((a, b) => {
    if (a.bonded !== b.bonded) return a.bonded ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
export type BluetoothOutgoingPayload = DistributiveOmit<LanMessage, 'v' | 'seq' | 'ts'>;

/**
 * Transport adapter wrapping native Android Bluetooth RFCOMM socket events
 * into the shared LanMessage protocol used by useLanGame.
 */
export class BluetoothChessPeer {
  private seq = 0;
  private lastRemoteSeq = -1;
  private connected = false;
  private closed = false;
  private listeners: PluginListenerHandle[] = [];

  public onMessage: ((msg: LanMessage) => void) | null = null;
  public onConnectionChange: ((state: LanConnectionState) => void) | null = null;
  public onError: ((code: string) => void) | null = null;

  public async attachListeners(): Promise<void> {
    await this.detachListeners();
    const plugin = getBluetoothChessPlugin();

    const connHandle = await plugin.addListener('btConnected', () => {
      if (this.closed) return;
      this.connected = true;
      this.onConnectionChange?.('connected');
    });

    const msgHandle = await plugin.addListener('btMessage', (payload) => {
      if (this.closed || typeof payload?.data !== 'string') return;
      this.handleRawLine(payload.data);
    });

    const discHandle = await plugin.addListener('btDisconnected', () => {
      if (this.closed) return;
      this.connected = false;
      this.onConnectionChange?.('disconnected');
    });

    this.listeners = [connHandle, msgHandle, discHandle];
  }

  public handleRawLine(rawLine: string): void {
    const parsed = parseLanMessage(rawLine);
    if (!parsed.ok) {
      this.onError?.('MALFORMED_MESSAGE');
      return;
    }
    if (!this.closed && !this.connected) {
      this.connected = true;
      this.onConnectionChange?.('connected');
    }
    if (parsed.message.type !== 'heartbeat' && parsed.message.seq <= this.lastRemoteSeq) {
      return;
    }
    this.lastRemoteSeq = Math.max(this.lastRemoteSeq, parsed.message.seq);
    this.onMessage?.(parsed.message);
  }

  public markConnected(): void {
    if (this.closed || this.connected) return;
    this.connected = true;
    this.onConnectionChange?.('connected');
  }

  public send(payload: BluetoothOutgoingPayload): boolean {
    if (this.closed || !this.connected) return false;
    const envelope = {
      ...payload,
      v: LAN_PROTOCOL_VERSION,
      seq: ++this.seq,
      ts: Date.now(),
    } as LanMessage;

    void getBluetoothChessPlugin()
      .sendMessage({ data: JSON.stringify(envelope) })
      .catch(() => {
        this.onError?.('BLUETOOTH_SEND_FAILED');
      });
    return true;
  }

  private async detachListeners(): Promise<void> {
    const current = this.listeners;
    this.listeners = [];
    await Promise.all(current.map((h) => h.remove().catch(() => undefined)));
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.connected = false;
    void this.detachListeners();
    if (isNativeAndroidBluetoothSupported()) {
      void getBluetoothChessPlugin().disconnect().catch(() => undefined);
    }
  }
}
