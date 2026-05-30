// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Subject, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-monitoring-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  template: `
    <div style="padding:32px; background:#030712; min-height:100vh;">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:24px;">
        <div>
          <h1 style="margin:0; font-size:24px; font-weight:700; color:#f1f5f9;">Monitoring</h1>
          <p style="margin:4px 0 0; color:#64748b; font-size:14px;">System health and execution metrics</p>
        </div>
        <!-- Live indicator -->
        <div style="display:flex; align-items:center; gap:6px; padding:4px 10px;
                    background:#0f172a; border:1px solid #1e293b; border-radius:20px;">
          <span style="width:7px; height:7px; border-radius:50%; background:#10b981;
                       display:inline-block; animation:pulse 2s infinite;"></span>
          <span style="color:#64748b; font-size:11px;">Auto-refreshing every 10s</span>
        </div>
      </div>

      <style>
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        .exec-link {
          display:flex; align-items:center; gap:12px; padding:8px 12px;
          background:#1e293b; border-radius:8px; text-decoration:none;
          cursor:pointer; transition:background 0.12s;
        }
        .exec-link:hover { background:#263548; }
      </style>

      <div *ngIf="stats" style="display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:16px;">

        <!-- Agents -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px;">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <mat-icon style="color:#3b82f6; font-size:20px; width:20px; height:20px;">smart_toy</mat-icon>
            <span style="color:#94a3b8; font-size:13px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em;">Agents</span>
            <span style="margin-left:auto; color:#334155; font-size:12px;">{{ stats.agents?.total ?? 0 }} total</span>
          </div>
          <div style="display:flex; gap:16px;">
            <div style="text-align:center;">
              <div style="color:#6ee7b7; font-size:22px; font-weight:700;">{{ stats.agents?.idle ?? 0 }}</div>
              <div style="color:#64748b; font-size:11px; margin-top:2px;">Idle</div>
            </div>
            <div style="text-align:center;">
              <div style="color:#93c5fd; font-size:22px; font-weight:700;">{{ stats.agents?.running ?? 0 }}</div>
              <div style="color:#64748b; font-size:11px; margin-top:2px;">Running</div>
            </div>
            <div style="text-align:center;">
              <div style="color:#fca5a5; font-size:22px; font-weight:700;">{{ stats.agents?.error ?? 0 }}</div>
              <div style="color:#64748b; font-size:11px; margin-top:2px;">Error</div>
            </div>
          </div>
        </div>

        <!-- Executions -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px;">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <mat-icon style="color:#10b981; font-size:20px; width:20px; height:20px;">bolt</mat-icon>
            <span style="color:#94a3b8; font-size:13px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em;">Executions Today</span>
          </div>
          <div style="display:flex; gap:16px;">
            <div style="text-align:center;">
              <div style="color:#6ee7b7; font-size:22px; font-weight:700;">{{ stats.executions?.completed_today ?? 0 }}</div>
              <div style="color:#64748b; font-size:11px; margin-top:2px;">Completed</div>
            </div>
            <div style="text-align:center;">
              <div style="color:#93c5fd; font-size:22px; font-weight:700;">{{ stats.executions?.running ?? 0 }}</div>
              <div style="color:#64748b; font-size:11px; margin-top:2px;">Running</div>
            </div>
            <div style="text-align:center;">
              <div style="color:#fca5a5; font-size:22px; font-weight:700;">{{ stats.executions?.failed_today ?? 0 }}</div>
              <div style="color:#64748b; font-size:11px; margin-top:2px;">Failed</div>
            </div>
          </div>
        </div>

        <!-- Channels -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px;">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <mat-icon style="color:#a855f7; font-size:20px; width:20px; height:20px;">hub</mat-icon>
            <span style="color:#94a3b8; font-size:13px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em;">Channels</span>
          </div>
          <div *ngFor="let ch of channelEntries()"
               style="display:flex; align-items:center; justify-content:space-between; padding:6px 0; border-bottom:1px solid #1e293b;">
            <span style="color:#cbd5e1; font-size:13px; text-transform:capitalize;">{{ ch[0] }}</span>
            <span style="color:#f1f5f9; font-weight:600; font-size:14px;">{{ ch[1] }}</span>
          </div>
          <div *ngIf="!channelEntries().length" style="color:#475569; font-size:13px;">No channels configured</div>
        </div>

        <!-- Costs -->
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px;">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <mat-icon style="color:#f59e0b; font-size:20px; width:20px; height:20px;">attach_money</mat-icon>
            <span style="color:#94a3b8; font-size:13px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em;">Costs Today</span>
          </div>
          <div style="color:#f1f5f9; font-size:24px; font-weight:700; font-family:monospace;">
            &#36;{{ (stats.costs?.total_today_usd ?? 0) | number:'1.4-4' }}
          </div>
          <div style="color:#64748b; font-size:12px; margin-top:4px;">USD (all executions)</div>
        </div>

        <!-- Recent Executions -->
        <div *ngIf="stats.recent_executions?.length"
             style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px;
                    grid-column: 1 / -1;">
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <mat-icon style="color:#60a5fa; font-size:20px; width:20px; height:20px;">history</mat-icon>
            <span style="color:#94a3b8; font-size:13px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em;">Recent Executions</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            <a *ngFor="let ex of stats.recent_executions"
               [routerLink]="['/executions', ex.id]"
               class="exec-link">

              <!-- Status dot -->
              <span style="width:8px; height:8px; border-radius:50%; flex-shrink:0;"
                    [style.background]="statusColor(ex.status)"></span>

              <!-- Name: workflow name, agent name, or fallback ID -->
              <span style="display:flex; flex-direction:column; flex:1; min-width:0;">
                <span style="color:#e2e8f0; font-size:13px; font-weight:500;
                             overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                  {{ ex.workflow_name || ex.agent_name || ('Execution ' + ex.id.slice(0,8)) }}
                </span>
                <span style="color:#475569; font-size:10px; margin-top:1px;">
                  {{ ex.workflow_name ? 'workflow' : (ex.agent_name ? 'standalone' : '') }}
                  · {{ ex.created_at | date:'HH:mm:ss' }}
                </span>
              </span>

              <!-- Status badge -->
              <span style="padding:1px 8px; border-radius:9999px; font-size:10px; font-weight:600;
                           flex-shrink:0; text-transform:capitalize;"
                    [style.background]="statusBg(ex.status)"
                    [style.color]="statusColor(ex.status)">
                {{ ex.status }}
              </span>

              <!-- Tokens -->
              <span *ngIf="ex.total_tokens"
                    style="color:#475569; font-size:11px; flex-shrink:0; font-family:monospace;">
                {{ ex.total_tokens | number }} tok
              </span>

              <!-- Cost -->
              <span style="color:#64748b; font-size:11px; flex-shrink:0; font-family:monospace; min-width:56px; text-align:right;">
                &#36;{{ ex.estimated_cost_usd | number:'1.4-4' }}
              </span>

              <!-- Duration -->
              <span *ngIf="ex.duration_ms"
                    style="color:#334155; font-size:11px; flex-shrink:0; font-family:monospace; min-width:42px; text-align:right;">
                {{ (ex.duration_ms / 1000) | number:'1.1-1' }}s
              </span>

              <!-- Arrow -->
              <mat-icon style="color:#334155; font-size:14px; width:14px; height:14px; flex-shrink:0;">
                chevron_right
              </mat-icon>
            </a>
          </div>
        </div>

      </div>

      <!-- Loading -->
      <div *ngIf="!stats" style="text-align:center; padding:80px 0; color:#64748b;">Loading…</div>
    </div>
  `,
})
export class MonitoringDashboardComponent implements OnInit, OnDestroy {
  stats: any = null;
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.loadStats();
    // Refresh every 10 seconds so running executions update without a page reload
    interval(10_000)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.loadStats());
  }

  private loadStats(): void {
    this.api.get<any>('/monitoring/dashboard').subscribe({
      next: r => this.stats = r.data,
      error: () => {},
    });
  }

  channelEntries(): [string, number][] {
    return Object.entries(this.stats?.channels || {});
  }

  statusColor(status: string): string {
    return { completed: '#10b981', running: '#3b82f6', failed: '#ef4444', pending: '#64748b' }[status] ?? '#64748b';
  }

  statusBg(status: string): string {
    return { completed: 'rgba(16,185,129,0.12)', running: 'rgba(59,130,246,0.12)', failed: 'rgba(239,68,68,0.12)', pending: 'rgba(100,116,139,0.12)' }[status] ?? 'rgba(100,116,139,0.12)';
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
