// ============================================================
// JUNO — Agent Detail Component
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, takeUntil } from 'rxjs';
import { AgentsApiService } from '../services/agents-api.service';
import { ApiService } from '../../../core/services/api.service';
import { WebSocketService } from '../../../core/services/websocket.service';

@Component({
  selector: 'app-agent-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule,
            MatIconModule, MatProgressSpinnerModule],
  template: `
    <div style="padding:32px; background:#030712; min-height:100vh; max-width:860px;">

      <!-- Loading -->
      <div *ngIf="loading" style="display:flex; justify-content:center; padding:80px 0;">
        <mat-spinner diameter="40"></mat-spinner>
      </div>

      <ng-container *ngIf="!loading && agent">

        <!-- ── Header ── -->
        <div style="display:flex; align-items:center; gap:12px; margin-bottom:28px;">
          <a routerLink="/agents"
             style="display:inline-flex; align-items:center; justify-content:center;
                    width:36px; height:36px; background:#1e293b; border:1px solid #334155;
                    border-radius:8px; color:#94a3b8; text-decoration:none; flex-shrink:0;">
            <mat-icon style="font-size:18px; width:18px; height:18px;">arrow_back</mat-icon>
          </a>
          <div style="display:flex; align-items:center; gap:12px; flex:1;">
            <div style="width:44px; height:44px; border-radius:10px; display:flex;
                        align-items:center; justify-content:center; font-weight:700;
                        font-size:18px; color:#fff; flex-shrink:0;"
                 [style.background]="agent.model?.startsWith('claude') ? '#7c3aed' : '#1d4ed8'">
              {{ agent.name.charAt(0).toUpperCase() }}
            </div>
            <div>
              <h1 style="margin:0; font-size:20px; font-weight:700; color:#f1f5f9;">{{ agent.name }}</h1>
              <p style="margin:2px 0 0; color:#64748b; font-size:13px;">{{ agent.role }}</p>
            </div>
          </div>
          <a [routerLink]="['/agents', agent.id, 'edit']"
             style="display:inline-flex; align-items:center; gap:6px; padding:8px 16px;
                    background:#1e293b; color:#94a3b8; border:1px solid #334155;
                    border-radius:8px; text-decoration:none; font-size:13px; font-weight:500;">
            <mat-icon style="font-size:16px; width:16px; height:16px;">edit</mat-icon>
            Edit
          </a>
        </div>

        <!-- ── Mock Channel Test Panel ── -->
        <div style="background:#0f172a; border:1px solid rgba(16,185,129,0.25);
                    border-radius:12px; padding:20px; margin-bottom:16px;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
            <mat-icon style="color:#10b981; font-size:18px; width:18px; height:18px;">computer</mat-icon>
            <span style="color:#6ee7b7; font-weight:600; font-size:14px;">Send Test Message</span>
            <span style="background:rgba(16,185,129,0.12); color:#6ee7b7; font-size:11px;
                         padding:1px 8px; border-radius:9999px; margin-left:4px;">Mock Channel</span>
          </div>
          <p style="color:#475569; font-size:12px; margin:0 0 14px;">
            No phone needed — routes directly through the agent runtime.
          </p>
          <div style="display:flex; gap:10px; align-items:center;">
            <input [(ngModel)]="testMessage" (keyup.enter)="sendTest()"
                   placeholder="Type a message and press Enter…"
                   style="flex:1; padding:10px 14px; background:#1e293b; border:1px solid #334155;
                          border-radius:8px; color:#f1f5f9; font-size:14px; outline:none;"
                   (focus)="inputFocused=true" (blur)="inputFocused=false"
                   [style.border-color]="inputFocused ? '#3b82f6' : '#334155'">
            <button (click)="sendTest()" [disabled]="sending || !testMessage.trim()"
                    style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px;
                           background:#2563eb; color:#fff; border:none; border-radius:8px;
                           font-size:14px; font-weight:500; cursor:pointer;"
                    [style.opacity]="sending || !testMessage.trim() ? '0.5' : '1'">
              <mat-spinner *ngIf="sending" diameter="16" style="display:inline-block;"></mat-spinner>
              <mat-icon *ngIf="!sending" style="font-size:18px; width:18px; height:18px;">send</mat-icon>
              {{ sending ? 'Sending…' : 'Send' }}
            </button>
          </div>
          <div *ngIf="testResponse"
               style="margin-top:14px; padding:14px; background:#1e293b;
                      border:1px solid #334155; border-radius:8px;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
              <mat-icon style="color:#60a5fa; font-size:16px; width:16px; height:16px;">smart_toy</mat-icon>
              <span style="color:#60a5fa; font-weight:600; font-size:13px;">{{ agent.name }}</span>
            </div>
            <p style="color:#e2e8f0; font-size:14px; margin:0; line-height:1.6; white-space:pre-wrap;">{{ testResponse }}</p>
            <div style="display:flex; gap:16px; margin-top:10px; padding-top:10px; border-top:1px solid #334155;">
              <span style="color:#475569; font-size:11px;">{{ testTokens?.total ?? 0 }} tokens</span>
              <span style="color:#475569; font-size:11px;">&#36;{{ testCost | number:'1.4-4' }}</span>
            </div>
          </div>
        </div>

        <!-- ── WhatsApp Channel ── -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px;
                    padding:20px; margin-bottom:16px;">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <mat-icon style="color:#25D366; font-size:22px; width:22px; height:22px;">phone_iphone</mat-icon>
            <div>
              <div style="color:#e2e8f0; font-weight:600; font-size:14px;">WhatsApp</div>
              <div style="color:#64748b; font-size:11px;">QR scan · No Meta Business account needed</div>
            </div>
            <div style="margin-left:auto;">
              <span *ngIf="waStatus === 'authenticated'"
                    style="background:#064e3b; color:#6ee7b7; font-size:11px;
                           padding:2px 8px; border-radius:9999px; font-weight:500;">
                ✓ {{ waPhone || 'Connected' }}
              </span>
              <span *ngIf="waStatus === 'pending_qr'"
                    style="background:#1e3a5f; color:#60a5fa; font-size:11px;
                           padding:2px 8px; border-radius:9999px;">
                Scan QR to link
              </span>
              <span *ngIf="!waChannel"
                    style="background:#1e293b; color:#64748b; font-size:11px;
                           padding:2px 8px; border-radius:9999px;">
                Not connected
              </span>
            </div>
          </div>

          <!-- Authenticated -->
          <div *ngIf="waStatus === 'authenticated'"
               style="display:flex; align-items:center; justify-content:space-between;
                      padding:10px 12px; background:#1e293b; border-radius:8px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <mat-icon style="color:#25D366; font-size:18px; width:18px; height:18px;">check_circle</mat-icon>
              <span style="color:#6ee7b7; font-size:13px;">Linked to {{ waPhone || 'your phone' }}</span>
            </div>
            <button (click)="disconnectWhatsApp()"
                    style="padding:4px 12px; background:rgba(239,68,68,0.1); color:#f87171;
                           border:1px solid rgba(239,68,68,0.2); border-radius:6px;
                           font-size:12px; cursor:pointer;">
              Disconnect
            </button>
          </div>

          <!-- Workflow trigger selector — shown when WA is authenticated -->
          <div *ngIf="waStatus === 'authenticated'"
               style="margin-top:14px; padding:14px 16px; background:#0f172a; border:1px solid #1e293b; border-radius:10px;">
            <div style="color:#e2e8f0; font-size:13px; font-weight:600; margin-bottom:10px; display:flex; align-items:center; gap:8px;">
              <mat-icon style="font-size:16px; width:16px; height:16px; color:#a78bfa;">account_tree</mat-icon>
              What triggers this WhatsApp channel?
            </div>
            <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">
              <!-- Direct agent option -->
              <label style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:10px 12px;
                            border:1px solid; border-radius:8px; transition:border-color 0.15s;"
                     [style.border-color]="!selectedWorkflowId ? '#3b82f6' : '#334155'"
                     [style.background]="!selectedWorkflowId ? 'rgba(59,130,246,0.06)' : '#1e293b'">
                <input type="radio" [checked]="!selectedWorkflowId" (change)="selectedWorkflowId=''"
                       style="accent-color:#3b82f6;">
                <div>
                  <div style="color:#e2e8f0; font-size:13px; font-weight:500;">Direct agent response</div>
                  <div style="color:#64748b; font-size:11px; margin-top:1px;">Messages go directly to this agent</div>
                </div>
              </label>
              <!-- Workflow option for each workflow -->
              <label *ngFor="let wf of workflows" style="display:flex; align-items:center; gap:10px; cursor:pointer;
                            padding:10px 12px; border:1px solid; border-radius:8px; transition:border-color 0.15s;"
                     [style.border-color]="selectedWorkflowId === wf.id ? '#a78bfa' : '#334155'"
                     [style.background]="selectedWorkflowId === wf.id ? 'rgba(167,139,250,0.06)' : '#1e293b'">
                <input type="radio" [checked]="selectedWorkflowId === wf.id" (change)="selectedWorkflowId = wf.id"
                       style="accent-color:#a78bfa;">
                <div>
                  <div style="color:#e2e8f0; font-size:13px; font-weight:500;">{{ wf.name }}</div>
                  <div style="color:#64748b; font-size:11px; margin-top:1px;">Workflow · {{ wf.status }}</div>
                </div>
              </label>
            </div>
            <button (click)="saveTrigger()" [disabled]="savingTrigger"
                    style="display:inline-flex; align-items:center; gap:6px; padding:8px 16px;
                           background:#7c3aed; color:#fff; border:none; border-radius:8px;
                           font-size:13px; font-weight:500; cursor:pointer; opacity:1;"
                    [style.opacity]="savingTrigger ? '0.6' : '1'">
              <mat-spinner *ngIf="savingTrigger" diameter="14" style="display:inline-block;"></mat-spinner>
              <mat-icon *ngIf="!savingTrigger" style="font-size:15px; width:15px; height:15px;">save</mat-icon>
              {{ savingTrigger ? 'Saving…' : 'Save trigger' }}
            </button>
          </div>

          <!-- QR code display -->
          <div *ngIf="waStatus === 'pending_qr'"
               style="display:flex; flex-direction:column; align-items:center; gap:14px; padding:16px 0;">
            <div *ngIf="qrDataUrl"
                 style="padding:12px; background:#fff; border-radius:12px; display:inline-block;">
              <img [src]="qrDataUrl" alt="WhatsApp QR Code"
                   style="width:200px; height:200px; display:block;">
            </div>
            <div *ngIf="!qrDataUrl"
                 style="width:200px; height:200px; background:#1e293b; border-radius:12px;
                        display:flex; align-items:center; justify-content:center;">
              <mat-spinner diameter="32"></mat-spinner>
            </div>
            <div style="text-align:center;">
              <p style="color:#e2e8f0; font-size:14px; font-weight:500; margin:0 0 4px;">
                Scan with WhatsApp on your phone
              </p>
              <p style="color:#64748b; font-size:12px; margin:0;">
                Settings → Linked Devices → Link a Device
              </p>
              <p style="color:#334155; font-size:11px; margin:8px 0 0;">
                QR code refreshes automatically every 20s
              </p>
            </div>
            <div style="display:flex; gap:8px;">
              <button (click)="refreshQr()"
                      style="display:inline-flex; align-items:center; gap:6px; padding:6px 16px;
                             background:#1e293b; color:#60a5fa; border:1px solid #334155;
                             border-radius:6px; font-size:12px; cursor:pointer;">
                <mat-icon style="font-size:14px; width:14px; height:14px;">refresh</mat-icon>
                Refresh QR
              </button>
              <button (click)="disconnectWhatsApp()"
                      style="padding:6px 16px; background:#1e293b; color:#64748b;
                             border:1px solid #334155; border-radius:6px; font-size:12px; cursor:pointer;">
                Cancel
              </button>
            </div>
          </div>

          <!-- Connect button -->
          <div *ngIf="!waChannel">
            <p style="color:#64748b; font-size:13px; margin:0 0 12px;">
              Link WhatsApp to receive and reply to messages through this agent.
              Your phone stays the primary device — this just adds a linked device.
            </p>
            <button (click)="connectWhatsApp()" [disabled]="connectingWa"
                    style="display:inline-flex; align-items:center; gap:8px; padding:10px 20px;
                           background:#075e54; color:#fff; border:none; border-radius:8px;
                           font-size:14px; font-weight:500; cursor:pointer;"
                    [style.opacity]="connectingWa ? '0.6' : '1'">
              <mat-spinner *ngIf="connectingWa" diameter="16" style="display:inline-block;"></mat-spinner>
              <mat-icon *ngIf="!connectingWa" style="font-size:18px; width:18px; height:18px;">phone_iphone</mat-icon>
              {{ connectingWa ? 'Starting session…' : 'Connect WhatsApp' }}
            </button>
          </div>
        </div>

        <!-- ── Agent Config ── -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px;">
          <h2 style="margin:0 0 16px; font-size:15px; font-weight:600; color:#e2e8f0;">Configuration</h2>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:16px;">
            <div>
              <div style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px;">Model</div>
              <div style="color:#f1f5f9; font-size:14px;">{{ agent.model }}</div>
            </div>
            <div>
              <div style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px;">Status</div>
              <span style="padding:2px 8px; border-radius:9999px; font-size:12px; font-weight:600;"
                    [style.background]="agent.status==='idle' ? '#064e3b' : '#1e3a5f'"
                    [style.color]="agent.status==='idle' ? '#6ee7b7' : '#93c5fd'">
                {{ agent.status }}
              </span>
            </div>
            <div>
              <div style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px;">Personality</div>
              <div style="color:#cbd5e1; font-size:13px;">{{ agent.personality || '—' }}</div>
            </div>
            <div>
              <div style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:4px;">Tools</div>
              <div style="color:#cbd5e1; font-size:13px;">{{ agent.tools?.join(', ') || 'None' }}</div>
            </div>
          </div>
          <div>
            <div style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:6px;">System Prompt</div>
            <pre style="color:#cbd5e1; font-size:12px; background:#1e293b; border:1px solid #334155;
                        border-radius:8px; padding:12px; margin:0; white-space:pre-wrap;
                        font-family:'JetBrains Mono','Consolas',monospace; line-height:1.6; max-height:180px; overflow-y:auto;">{{ agent.system_prompt }}</pre>
          </div>
        </div>
      </ng-container>

      <div *ngIf="!loading && !agent"
           style="text-align:center; padding:80px 0; color:#64748b;">Agent not found</div>
    </div>
  `,
})
export class AgentDetailComponent implements OnInit, OnDestroy {
  agent: any = null;
  loading = true;

  // Mock channel test
  testMessage = '';
  testResponse = '';
  testTokens: any = null;
  testCost = 0;
  sending = false;
  inputFocused = false;

  // Channel state
  waChannel: any = null;
  waStatus: 'none' | 'pending_qr' | 'authenticated' | 'disconnected' = 'none';
  waPhone = '';
  qrDataUrl = '';
  connectingWa = false;

  // Workflow trigger
  workflows: any[] = [];
  selectedWorkflowId = '';
  savingTrigger = false;

  private destroy$ = new Subject<void>();
  private waChannelId = '';

  constructor(
    private route: ActivatedRoute,
    private svc: AgentsApiService,
    private api: ApiService,
    private ws: WebSocketService,
    private snack: MatSnackBar,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.svc.get(id).subscribe({
      next: r => {
        this.agent = r.data;
        this.loading = false;
        this.loadChannels();
      },
      error: () => { this.loading = false; }
    });

    // WhatsApp WebSocket events
    this.ws.on<any>('whatsapp:qr').pipe(takeUntil(this.destroy$)).subscribe(d => {
      if (this.matchesWa(d)) {
        this.qrDataUrl = d.qr;
        this.waStatus = 'pending_qr';
      }
    });

    this.ws.on<any>('whatsapp:ready').pipe(takeUntil(this.destroy$)).subscribe(d => {
      if (this.matchesWa(d)) {
        this.waStatus = 'authenticated';
        this.waPhone = d.phoneNumber || '';
        this.qrDataUrl = '';
        this.snack.open(`WhatsApp connected — ${this.waPhone}`, '✕', { duration: 4000 });
      }
    });

    this.ws.on<any>('whatsapp:disconnected').pipe(takeUntil(this.destroy$)).subscribe(d => {
      if (this.matchesWa(d)) {
        if (this.waStatus !== 'authenticated') {
          this.waStatus = 'pending_qr';
          this.qrDataUrl = '';
        }
      }
    });

    this.loadWorkflows();
  }

  private matchesWa(d: any): boolean {
    return (this.waChannelId && d.channelId === this.waChannelId)
        || (this.agent?.id && d.agentId === this.agent.id);
  }

  private loadChannels(): void {
    this.api.get<any>('/channels', { agent_id: this.agent?.id }).subscribe({
      next: r => {
        const channels: any[] = r.data || [];
        this.waChannel = channels.find(c => c.channel_type === 'whatsapp') || null;
        if (this.waChannel) {
          this.waChannelId = this.waChannel.id;
          this.waStatus = this.waChannel.status || 'pending_qr';
          this.waPhone  = this.waChannel.config?.phone_number || '';
          this.selectedWorkflowId = this.waChannel.config?.workflow_id || '';
          this.ws.subscribeToWhatsApp(this.waChannelId);
          if (this.waStatus !== 'authenticated') {
            this.refreshQr();
          }
        }
      },
    });
  }

  private loadWorkflows(): void {
    this.api.get<any>('/workflows').subscribe({
      next: r => this.workflows = r.data || [],
      error: () => {},
    });
  }

  refreshQr(): void {
    if (!this.waChannelId) return;
    this.qrDataUrl = '';
    this.waStatus = 'pending_qr';
    this.api.post<any>(`/channels/${this.waChannelId}/reconnect`, {}).subscribe({
      next: () => { /* QR arrives via WS */ },
      error: () => {},
    });
  }

  // ── Mock channel ──────────────────────────────────────────
  sendTest(): void {
    if (!this.testMessage.trim() || !this.agent) return;
    this.sending = true;
    this.testResponse = '';
    this.svc.sendMockMessage(this.agent.id, this.testMessage).subscribe({
      next: r => {
        this.sending = false;
        this.testResponse = r.data.agent_response;
        this.testTokens = r.data.tokens;
        this.testCost = r.data.cost_usd;
      },
      error: err => {
        this.sending = false;
        this.snack.open(err.error?.error?.message || 'Agent failed to respond', '✕', { duration: 4000 });
      }
    });
  }

  // ── WhatsApp ──────────────────────────────────────────────
  connectWhatsApp(): void {
    this.connectingWa = true;
    this.api.post<any>('/channels', {
      agent_id: this.agent.id,
      channel_type: 'whatsapp',
    }).subscribe({
      next: r => {
        this.connectingWa = false;
        this.waChannel = r.data;
        this.waChannelId = r.data.id;
        this.waStatus = 'pending_qr';
        this.ws.subscribeToWhatsApp(this.waChannelId);
        this.snack.open('WhatsApp session starting — QR code will appear shortly', '✕', { duration: 3000 });
      },
      error: err => {
        this.connectingWa = false;
        this.snack.open(err.error?.error?.message || 'Failed to start WhatsApp session', '✕', { duration: 4000 });
      },
    });
  }

  disconnectWhatsApp(): void {
    if (!this.waChannelId) { this.waChannel = null; this.waStatus = 'none'; return; }
    this.api.delete<void>(`/channels/${this.waChannelId}`).subscribe({
      next: () => {
        this.waChannel = null;
        this.waChannelId = '';
        this.waStatus = 'none';
        this.waPhone = '';
        this.qrDataUrl = '';
        this.snack.open('WhatsApp disconnected', '✕', { duration: 2000 });
      },
      error: () => {
        this.waChannel = null; this.waStatus = 'none'; this.qrDataUrl = '';
      },
    });
  }

  saveTrigger(): void {
    if (!this.waChannelId) return;
    this.savingTrigger = true;
    const body = this.selectedWorkflowId
      ? { workflow_id: this.selectedWorkflowId }
      : { workflow_id: null };
    this.api.put<any>(`/channels/${this.waChannelId}/config`, body).subscribe({
      next: () => {
        this.savingTrigger = false;
        this.snack.open(
          this.selectedWorkflowId ? 'WhatsApp will now trigger the selected workflow' : 'WhatsApp set to direct agent mode',
          '✕', { duration: 3000 }
        );
      },
      error: () => { this.savingTrigger = false; },
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
