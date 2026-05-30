// ============================================================
// JUNO — Socket.IO WebSocket Service
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Injectable, OnDestroy } from '@angular/core';
import { Observable, Subject, filter, map } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';

export interface SocketEvent {
  event: string;
  data: unknown;
}

@Injectable({ providedIn: 'root' })
export class WebSocketService implements OnDestroy {
  private socket: Socket;
  private events$ = new Subject<SocketEvent>();

  constructor() {
    this.socket = io(environment.wsUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionDelay: 1000,
    });

    // Forward all events into the Subject
    [
      'execution:started', 'execution:log', 'execution:message',
      'execution:token', 'execution:metrics', 'execution:completed',
      'execution:failed', 'agent:status',
      'whatsapp:qr', 'whatsapp:ready', 'whatsapp:disconnected',
    ].forEach(event => {
      this.socket.on(event, (data: unknown) => this.events$.next({ event, data }));
    });
  }

  /** Subscribe to a specific Socket.IO event. */
  on<T>(event: string): Observable<T> {
    return this.events$.pipe(
      filter(e => e.event === event),
      map(e => e.data as T)
    );
  }

  subscribeToExecution(executionId: string): void {
    this.socket.emit('subscribe:execution', { executionId });
  }

  unsubscribeFromExecution(executionId: string): void {
    this.socket.emit('unsubscribe:execution', { executionId });
  }

  subscribeToWhatsApp(channelId: string): void {
    this.socket.emit('subscribe:whatsapp', { channelId });
  }

  get isConnected(): boolean {
    return this.socket.connected;
  }

  ngOnDestroy(): void {
    this.socket.disconnect();
    this.events$.complete();
  }
}
