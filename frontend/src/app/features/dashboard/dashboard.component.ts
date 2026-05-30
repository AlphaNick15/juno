// ============================================================
// JUNO — Dashboard Component
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatButtonModule],
  template: `
    <div style="padding:32px; background:#030712; min-height:100vh;">
      <!-- Header -->
      <div style="margin-bottom:28px;">
        <h1 style="margin:0; font-size:24px; font-weight:700; color:#f9fafb;">Dashboard</h1>
        <p style="margin:4px 0 0; color:#6b7280; font-size:14px;">JUNO AI Agent Orchestration Platform</p>
      </div>

      <!-- Stats grid -->
      <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:16px; margin-bottom:28px;">

        <div style="background:#111827; border:1px solid #1f2937; border-radius:12px; padding:20px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="color:#9ca3af; font-size:13px; font-weight:500;">Agents</span>
            <div style="background:rgba(59,130,246,0.15); border-radius:8px; padding:6px;">
              <mat-icon style="color:#3b82f6; font-size:18px; width:18px; height:18px; display:block;">smart_toy</mat-icon>
            </div>
          </div>
          <span style="color:#f9fafb; font-size:28px; font-weight:700;">{{ stats?.agents?.total ?? '—' }}</span>
          <span style="color:#6b7280; font-size:12px;">{{ stats?.agents?.running ?? 0 }} running</span>
        </div>

        <div style="background:#111827; border:1px solid #1f2937; border-radius:12px; padding:20px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="color:#9ca3af; font-size:13px; font-weight:500;">Workflows</span>
            <div style="background:rgba(168,85,247,0.15); border-radius:8px; padding:6px;">
              <mat-icon style="color:#a855f7; font-size:18px; width:18px; height:18px; display:block;">account_tree</mat-icon>
            </div>
          </div>
          <span style="color:#f9fafb; font-size:28px; font-weight:700;">{{ stats?.workflows?.total ?? '—' }}</span>
          <span style="color:#6b7280; font-size:12px;">{{ stats?.workflows?.active ?? 0 }} active</span>
        </div>

        <div style="background:#111827; border:1px solid #1f2937; border-radius:12px; padding:20px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="color:#9ca3af; font-size:13px; font-weight:500;">Runs Today</span>
            <div style="background:rgba(16,185,129,0.15); border-radius:8px; padding:6px;">
              <mat-icon style="color:#10b981; font-size:18px; width:18px; height:18px; display:block;">bolt</mat-icon>
            </div>
          </div>
          <span style="color:#f9fafb; font-size:28px; font-weight:700;">{{ stats?.executions?.completed_today ?? '—' }}</span>
          <span style="color:#6b7280; font-size:12px;">{{ stats?.executions?.failed_today ?? 0 }} failed</span>
        </div>

        <div style="background:#111827; border:1px solid #1f2937; border-radius:12px; padding:20px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="color:#9ca3af; font-size:13px; font-weight:500;">Cost Today</span>
            <div style="background:rgba(245,158,11,0.15); border-radius:8px; padding:6px;">
              <mat-icon style="color:#f59e0b; font-size:18px; width:18px; height:18px; display:block;">attach_money</mat-icon>
            </div>
          </div>
          <span style="color:#f9fafb; font-size:28px; font-weight:700;">\${{ (stats?.costs?.total_today_usd ?? 0) | number:'1.2-2' }}</span>
          <span style="color:#6b7280; font-size:12px;">USD</span>
        </div>

      </div>

      <!-- Quick actions -->
      <div style="margin-bottom:28px;">
        <h2 style="margin:0 0 14px; font-size:16px; font-weight:600; color:#e5e7eb;">Quick Actions</h2>
        <div style="display:flex; gap:12px; flex-wrap:wrap;">
          <a routerLink="/agents/new"
             style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#2563eb; color:#fff; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500; transition:background 0.15s;">
            <mat-icon style="font-size:18px; width:18px; height:18px;">add</mat-icon>
            New Agent
          </a>
          <a routerLink="/workflows/new"
             style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#1f2937; color:#d1d5db; border:1px solid #374151; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
            <mat-icon style="font-size:18px; width:18px; height:18px;">account_tree</mat-icon>
            New Workflow
          </a>
          <a routerLink="/monitoring"
             style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#1f2937; color:#d1d5db; border:1px solid #374151; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
            <mat-icon style="font-size:18px; width:18px; height:18px;">monitor_heart</mat-icon>
            Monitoring
          </a>
        </div>
      </div>

      <!-- Recent executions -->
      <div *ngIf="stats?.recent_executions?.length">
        <h2 style="margin:0 0 14px; font-size:16px; font-weight:600; color:#e5e7eb;">Recent Executions</h2>
        <div style="background:#111827; border:1px solid #1f2937; border-radius:12px; overflow:hidden;">
          <div *ngFor="let exec of stats.recent_executions; let last = last"
               style="display:flex; align-items:center; gap:12px; padding:12px 16px;"
               [style.border-bottom]="last ? 'none' : '1px solid #1f2937'">
            <div [style.width]="'8px'" [style.height]="'8px'" [style.border-radius]="'50%'"
                 [style.background]="exec.status === 'completed' ? '#10b981' : exec.status === 'running' ? '#3b82f6' : '#ef4444'">
            </div>
            <span style="color:#9ca3af; font-family:monospace; font-size:12px;">{{ exec.id.slice(0,8) }}...</span>
            <span style="color:#f9fafb; font-size:13px; text-transform:capitalize;">{{ exec.status }}</span>
            <span *ngIf="exec.created_at" style="margin-left:auto; color:#6b7280; font-size:12px;"
                  [title]="exec.created_at | date:'full'">{{ exec.created_at | date:'MMM d, h:mm:ss a' }}</span>
            <span style="color:#6b7280; font-size:12px;" [style.margin-left]="exec.created_at ? '0' : 'auto'">\${{ exec.estimated_cost_usd | number:'1.4-4' }}</span>
          </div>
        </div>
      </div>

      <!-- Empty state -->
      <div *ngIf="!loading && (!stats?.agents?.total)" style="text-align:center; padding:60px 0;">
        <mat-icon style="color:#374151; font-size:64px; width:64px; height:64px; display:block; margin:0 auto 16px;">smart_toy</mat-icon>
        <p style="color:#6b7280; font-size:16px; margin:0 0 8px;">No agents yet</p>
        <p style="color:#4b5563; font-size:14px; margin:0 0 20px;">Create your first agent to get started with JUNO</p>
        <a routerLink="/agents/new"
           style="display:inline-flex; align-items:center; gap:8px; padding:10px 20px; background:#2563eb; color:#fff; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
          <mat-icon style="font-size:18px; width:18px; height:18px;">add</mat-icon>
          Create First Agent
        </a>
      </div>
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  stats: any = null;
  loading = true;

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.api.get<any>('/monitoring/dashboard').subscribe({
      next: r => { this.stats = r.data; this.loading = false; },
      error: () => { this.loading = false; }
    });
  }
}
