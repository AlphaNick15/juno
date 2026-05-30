// ============================================================
// JUNO — Execution Detail Component (Live Monitoring)
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subject, interval, takeUntil, takeWhile } from 'rxjs';
import { WebSocketService } from '../../../core/services/websocket.service';
import { ApiService } from '../../../core/services/api.service';

interface LogEntry  { level: string; message: string; agentName?: string; timestamp: string; }
interface MsgEntry  { fromAgent?: any; toAgent?: any; channel: string; role: string; content: string; timestamp: string; }

const LEVEL_ICON: Record<string, string> = {
  info: '●', warn: '▲', error: '✖', debug: '·'
};
const LEVEL_COLOR: Record<string, string> = {
  info: '#60a5fa', warn: '#f59e0b', error: '#f87171', debug: '#475569'
};
const CHANNEL_ICON: Record<string, string> = {
  whatsapp: '📱', mock: '🖥', internal: '🤖', scheduler: '⏰'
};

@Component({
  selector: 'app-execution-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatProgressSpinnerModule],
  styles: [`
    @keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }
  `],
  template: `
    <div style="padding:28px; background:#030712; min-height:100vh;">

      <!-- Header -->
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:20px; flex-wrap:wrap;">
        <button (click)="goBack()"
                style="display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#94a3b8; cursor:pointer; flex-shrink:0;">
          <mat-icon style="font-size:16px; width:16px; height:16px;">arrow_back</mat-icon>
        </button>

        <div>
          <div style="display:flex; align-items:center; gap:10px;">
            <h1 style="margin:0; font-size:18px; font-weight:700; color:#f1f5f9;">
              Execution
            </h1>
            <code style="color:#60a5fa; font-size:12px; background:#1e293b; padding:2px 8px; border-radius:4px;">
              {{ executionId?.slice(0,8) }}…
            </code>
            <!-- Status badge -->
            <span style="padding:2px 10px; border-radius:9999px; font-size:11px; font-weight:600;"
                  [style.background]="statusBg" [style.color]="statusColor">
              {{ status }}
              <span *ngIf="status==='running'"> ·
                <mat-spinner diameter="10" style="display:inline-block; vertical-align:middle;"></mat-spinner>
              </span>
            </span>
          </div>
        </div>

        <!-- Live metrics -->
        <div style="margin-left:auto; display:flex; gap:10px; flex-wrap:wrap;">
          <div style="background:#0f172a; border:1px solid #1e293b; border-radius:8px; padding:6px 14px; text-align:center; min-width:80px;">
            <div style="color:#60a5fa; font-size:16px; font-weight:700; font-family:monospace;">
              {{ metrics.totalTokens | number }}
            </div>
            <div style="color:#475569; font-size:10px;">tokens</div>
          </div>
          <div style="background:#0f172a; border:1px solid #1e293b; border-radius:8px; padding:6px 14px; text-align:center; min-width:80px;">
            <div style="color:#10b981; font-size:16px; font-weight:700; font-family:monospace;">
              &#36;{{ metrics.estimatedCostUsd | number:'1.4-4' }}
            </div>
            <div style="color:#475569; font-size:10px;">USD</div>
          </div>
          <div *ngIf="durationMs" style="background:#0f172a; border:1px solid #1e293b; border-radius:8px; padding:6px 14px; text-align:center; min-width:80px;">
            <div style="color:#a855f7; font-size:16px; font-weight:700; font-family:monospace;">
              {{ (durationMs / 1000) | number:'1.1-1' }}s
            </div>
            <div style="color:#475569; font-size:10px;">duration</div>
          </div>
        </div>
      </div>

      <!-- Main panels -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px;">

        <!-- Log Stream -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; overflow:hidden;">
          <div style="display:flex; align-items:center; gap:8px; padding:12px 16px; border-bottom:1px solid #1e293b;">
            <mat-icon style="color:#3b82f6; font-size:16px; width:16px; height:16px;">terminal</mat-icon>
            <span style="color:#e2e8f0; font-weight:600; font-size:13px;">Live Logs</span>
            <span *ngIf="status==='running'"
                  style="margin-left:auto; background:#1e3a5f; color:#60a5fa; font-size:10px; padding:1px 6px; border-radius:4px;">
              LIVE
            </span>
            <span *ngIf="status==='completed' || status==='failed'"
                  style="margin-left:auto; color:#475569; font-size:10px;">
              {{ logs.length }} entries
            </span>
          </div>
          <div #logContainer
               style="height:320px; overflow-y:auto; padding:10px; font-family:'JetBrains Mono',monospace; font-size:11px; line-height:1.6;">
            <div *ngFor="let log of logs" style="display:flex; gap:8px; margin-bottom:2px; align-items:flex-start;">
              <span style="color:#334155; flex-shrink:0; font-size:10px; padding-top:1px;">
                {{ log.timestamp | date:'HH:mm:ss' }}
              </span>
              <span style="flex-shrink:0; width:6px; padding-top:3px;"
                    [style.color]="getLevelColor(log.level)">
                {{ getLevelIcon(log.level) }}
              </span>
              <span *ngIf="log.agentName"
                    style="color:#a78bfa; flex-shrink:0; font-size:10px; padding-top:1px; max-width:100px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                [{{ log.agentName }}]
              </span>
              <span [style.color]="getLevelColor(log.level)" style="word-break:break-word;">
                {{ log.message }}
              </span>
            </div>

            <!-- Live streaming token output (shown while agent is generating) -->
            <div *ngIf="streamingText" style="display:flex; gap:8px; margin-bottom:2px; border-left:2px solid #3b82f6; padding-left:8px;">
              <span style="color:#334155; flex-shrink:0; font-size:10px; padding-top:1px;">live</span>
              <span style="color:#60a5fa; flex-shrink:0; font-size:10px; padding-top:1px;">[{{ streamingAgent }}]</span>
              <span style="color:#94a3b8; word-break:break-word; font-style:italic;">{{ streamingText }}<span style="animation:blink 1s infinite;">▍</span></span>
            </div>

            <!-- Empty states -->
            <div *ngIf="logs.length===0 && !streamingText && status==='pending'"
                 style="display:flex; flex-direction:column; align-items:center; justify-content:center; height:200px; color:#334155;">
              <mat-spinner diameter="24" style="margin-bottom:12px;"></mat-spinner>
              <span>Waiting to start…</span>
            </div>
            <div *ngIf="logs.length===0 && !streamingText && status==='running'"
                 style="display:flex; flex-direction:column; align-items:center; justify-content:center; height:200px; color:#334155;">
              <mat-spinner diameter="24" style="margin-bottom:12px;"></mat-spinner>
              <span>Agents are working…</span>
            </div>
            <div *ngIf="logs.length===0 && (status==='completed' || status==='failed')"
                 style="display:flex; align-items:center; justify-content:center; height:200px; color:#334155;">
              <span>No log entries recorded</span>
            </div>
          </div>
        </div>

        <!-- Message Timeline -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; overflow:hidden;">
          <div style="display:flex; align-items:center; gap:8px; padding:12px 16px; border-bottom:1px solid #1e293b;">
            <mat-icon style="color:#a855f7; font-size:16px; width:16px; height:16px;">forum</mat-icon>
            <span style="color:#e2e8f0; font-weight:600; font-size:13px;">Messages</span>
            <span style="margin-left:auto; color:#475569; font-size:10px;">{{ messages.length }}</span>
          </div>
          <div style="height:320px; overflow-y:auto; padding:10px;">
            <div *ngFor="let msg of messages"
                 style="margin-bottom:10px; padding:10px 12px; border-radius:8px; border:1px solid;"
                 [style.background]="msg.role==='user' ? '#0a1628' : '#0c1a2e'"
                 [style.border-color]="msg.role==='user' ? '#1e293b' : '#1e3a5f'">

              <!-- Message header -->
              <div style="display:flex; align-items:center; gap:6px; margin-bottom:6px;">
                <span style="font-size:12px;">{{ getChannelIcon(msg.channel) }}</span>
                <span style="color:#60a5fa; font-weight:600; font-size:12px;">
                  {{ msg.fromAgent?.name || 'User' }}
                </span>
                <span *ngIf="msg.toAgent?.name" style="color:#334155; font-size:11px;">→</span>
                <span *ngIf="msg.toAgent?.name" style="color:#a78bfa; font-size:11px;">
                  {{ msg.toAgent.name }}
                </span>
                <span style="margin-left:auto; color:#334155; font-size:10px;">
                  {{ msg.timestamp | date:'HH:mm:ss' }}
                </span>
              </div>

              <!-- Message content -->
              <p style="color:#cbd5e1; font-size:12px; margin:0; line-height:1.5;
                         max-height:80px; overflow:hidden; position:relative;">
                {{ msg.content }}
              </p>
            </div>

            <div *ngIf="messages.length===0"
                 style="display:flex; align-items:center; justify-content:center; height:200px; color:#334155; font-size:13px;">
              No messages yet
            </div>
          </div>
        </div>
      </div>

      <!-- Final Output -->
      <div *ngIf="output"
           style="background:#0f172a; border:1px solid rgba(16,185,129,0.3); border-radius:12px; overflow:hidden;">
        <div style="display:flex; align-items:center; gap:8px; padding:12px 16px; border-bottom:1px solid #1e293b;">
          <mat-icon style="color:#10b981; font-size:16px; width:16px; height:16px;">check_circle</mat-icon>
          <span style="color:#6ee7b7; font-weight:600; font-size:13px;">Final Output</span>
        </div>
        <pre style="margin:0; padding:16px; color:#e2e8f0; font-size:13px; line-height:1.6;
                    white-space:pre-wrap; word-break:break-word; max-height:300px; overflow-y:auto;
                    font-family:'JetBrains Mono',monospace;">{{ output }}</pre>
      </div>

      <!-- Error panel -->
      <div *ngIf="errorMessage"
           style="background:#0f172a; border:1px solid rgba(239,68,68,0.3); border-radius:12px; padding:16px; margin-top:16px;">
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
          <mat-icon style="color:#ef4444; font-size:16px; width:16px; height:16px;">error</mat-icon>
          <span style="color:#f87171; font-weight:600; font-size:13px;">Execution Failed</span>
        </div>
        <code style="color:#fca5a5; font-size:12px; white-space:pre-wrap;">{{ errorMessage }}</code>
      </div>
    </div>
  `,
})
export class ExecutionDetailComponent implements OnInit, OnDestroy {
  @ViewChild('logContainer') logContainer!: ElementRef;

  executionId?: string;
  status = 'pending';
  logs: LogEntry[] = [];
  messages: MsgEntry[] = [];
  metrics = { totalTokens: 0, promptTokens: 0, completionTokens: 0, estimatedCostUsd: 0 };
  durationMs = 0;
  output: string | null = null;
  errorMessage: string | null = null;
  // Live token stream — shows what the current agent is generating
  streamingText = '';
  streamingAgent = '';

  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private ws: WebSocketService,
    private api: ApiService,
    private location: Location,
  ) {}

  goBack(): void { this.location.back(); }

  get statusBg(): string {
    return { pending:'#1e293b', running:'#1e3a5f', completed:'#064e3b', failed:'#7f1d1d' }[this.status] ?? '#1e293b';
  }
  get statusColor(): string {
    return { pending:'#94a3b8', running:'#93c5fd', completed:'#6ee7b7', failed:'#fca5a5' }[this.status] ?? '#94a3b8';
  }
  getLevelIcon(l: string): string  { return LEVEL_ICON[l]  ?? '·'; }
  getLevelColor(l: string): string { return LEVEL_COLOR[l] ?? '#64748b'; }
  getChannelIcon(c: string): string { return CHANNEL_ICON[c] ?? '🔗'; }

  ngOnInit(): void {
    this.executionId = this.route.snapshot.paramMap.get('id') || undefined;
    if (!this.executionId) return;

    // Subscribe to real-time WebSocket events
    this.ws.subscribeToExecution(this.executionId);

    this.ws.on<any>('execution:started').pipe(takeUntil(this.destroy$))
      .subscribe(d => { if (d.executionId === this.executionId) this.status = 'running'; });

    this.ws.on<any>('execution:log').pipe(takeUntil(this.destroy$))
      .subscribe(d => {
        if (d.executionId !== this.executionId) return;
        this.logs.push({ level: d.level, message: d.message, agentName: d.agentName, timestamp: d.timestamp });
        setTimeout(() => this.scrollLogs(), 50);
      });

    this.ws.on<any>('execution:message').pipe(takeUntil(this.destroy$))
      .subscribe(d => {
        if (d.executionId !== this.executionId) return;
        this.messages.push({ fromAgent: d.fromAgent, toAgent: d.toAgent, channel: d.channel, role: d.role, content: d.content, timestamp: d.timestamp });
      });

    // Token streaming — shows what the agent is currently generating
    this.ws.on<any>('execution:token').pipe(takeUntil(this.destroy$))
      .subscribe(d => {
        if (d.executionId !== this.executionId) return;
        this.streamingText = d.accumulated || '';
        this.streamingAgent = d.agentName || 'Agent';
        this.scrollLogs();
      });

    this.ws.on<any>('execution:metrics').pipe(takeUntil(this.destroy$))
      .subscribe(d => {
        if (d.executionId !== this.executionId) return;
        this.metrics = { totalTokens: d.totalTokens, promptTokens: d.promptTokens, completionTokens: d.completionTokens, estimatedCostUsd: d.estimatedCostUsd };
      });

    this.ws.on<any>('execution:completed').pipe(takeUntil(this.destroy$))
      .subscribe(d => {
        if (d.executionId !== this.executionId) return;
        this.status = 'completed';
        this.streamingText = '';  // clear live stream when done
        this.durationMs = d.durationMs;
        if (d.metrics) this.metrics = { totalTokens: d.metrics.totalTokens ?? d.metrics.total_tokens ?? 0, promptTokens: d.metrics.promptTokens ?? 0, completionTokens: d.metrics.completionTokens ?? 0, estimatedCostUsd: d.metrics.estimatedCostUsd ?? d.metrics.estimated_cost_usd ?? 0 };
        const result = d.output?.result ?? d.output?.response ?? (typeof d.output === 'string' ? d.output : null);
        if (result) this.output = result;
      });

    this.ws.on<any>('execution:failed').pipe(takeUntil(this.destroy$))
      .subscribe(d => {
        if (d.executionId !== this.executionId) return;
        this.status = 'failed';
        this.errorMessage = d.error;
      });

    // Load existing data from DB (for executions that already completed)
    this.loadFromApi();

    // Poll for status updates if execution is still running
    // (fallback when WS events fired before page loaded)
    interval(3000).pipe(
      takeUntil(this.destroy$),
      takeWhile(() => this.status === 'pending' || this.status === 'running'),
    ).subscribe(() => this.loadFromApi());
  }

  private loadFromApi(): void {
    if (!this.executionId) return;

    this.api.get<any>(`/monitoring/executions/${this.executionId}`).subscribe({
      next: r => {
        const d = r.data;
        if (['completed','failed'].includes(d.status)) {
          this.status = d.status;
          if (d.metrics) {
            this.metrics = {
              totalTokens: d.metrics.total_tokens ?? 0,
              promptTokens: d.metrics.prompt_tokens ?? 0,
              completionTokens: d.metrics.completion_tokens ?? 0,
              estimatedCostUsd: d.metrics.estimated_cost_usd ?? 0,
            };
          }
          if (d.started_at && d.completed_at) {
            this.durationMs = new Date(d.completed_at).getTime() - new Date(d.started_at).getTime();
          }
          if (d.output?.result || d.output?.response) {
            this.output = d.output.result ?? d.output.response;
          }
          if (d.error_message) this.errorMessage = d.error_message;
        } else if (d.status === 'running' && this.status === 'pending') {
          this.status = 'running';
        }
      },
    });

    this.api.get<any>(`/monitoring/executions/${this.executionId}/messages`).subscribe({
      next: r => {
        if (r.data?.length > this.messages.length) {
          // Merge new messages not already shown via WS
          // DB messages now return fromAgent/toAgent objects (same as WS format)
          const existingIds = new Set(this.messages.map((m: any) => m.id).filter(Boolean));
          const newMsgs = r.data.filter((m: any) => !existingIds.has(m.id));
          this.messages = [...this.messages, ...newMsgs];
        }
      },
    });

    this.api.get<any>(`/monitoring/executions/${this.executionId}/logs`).subscribe({
      next: r => {
        if (r.data?.length > this.logs.length) {
          const existingTimestamps = new Set(this.logs.map(l => l.timestamp));
          const newLogs = r.data.filter((l: any) => !existingTimestamps.has(l.timestamp));
          this.logs = [...this.logs, ...newLogs];
          setTimeout(() => this.scrollLogs(), 100);
        }
      },
    });
  }

  private scrollLogs(): void {
    if (this.logContainer) {
      const el = this.logContainer.nativeElement;
      el.scrollTop = el.scrollHeight;
    }
  }

  ngOnDestroy(): void {
    if (this.executionId) this.ws.unsubscribeFromExecution(this.executionId);
    this.destroy$.next();
    this.destroy$.complete();
  }
}
