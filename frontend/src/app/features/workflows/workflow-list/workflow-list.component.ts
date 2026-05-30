// ============================================================
// JUNO — Workflow List Component
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiService } from '../../../core/services/api.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-workflow-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, MatIconModule,
            MatProgressSpinnerModule, MatMenuModule, MatButtonModule],
  template: `
    <div style="padding:32px; background:#030712; min-height:100vh;">

      <!-- Header -->
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:24px;">
        <div>
          <h1 style="margin:0; font-size:24px; font-weight:700; color:#f1f5f9;">Workflows</h1>
          <p style="margin:4px 0 0; color:#64748b; font-size:14px;">Build and manage multi-agent workflows</p>
        </div>
        <a routerLink="/workflows/new"
           style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#2563eb; color:#fff; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
          <mat-icon style="font-size:18px; width:18px; height:18px;">add</mat-icon>
          New Workflow
        </a>
      </div>

      <!-- Loading -->
      <div *ngIf="loading" style="display:flex; justify-content:center; padding:80px 0;">
        <mat-spinner diameter="40"></mat-spinner>
      </div>

      <!-- Empty -->
      <div *ngIf="!loading && workflows.length === 0" style="text-align:center; padding:80px 0;">
        <mat-icon style="color:#1e293b; font-size:64px; width:64px; height:64px; display:block; margin:0 auto 16px;">account_tree</mat-icon>
        <p style="color:#64748b; font-size:16px; margin:0 0 20px;">No workflows yet</p>
        <a routerLink="/workflows/new"
           style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#2563eb; color:#fff; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
          Create Workflow
        </a>
      </div>

      <!-- Grid -->
      <div *ngIf="!loading && workflows.length > 0"
           style="display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:16px;">

        <div *ngFor="let wf of workflows"
             style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; padding:20px; transition:border-color 0.15s;"
             (mouseenter)="hovered=wf.id" (mouseleave)="hovered=null"
             [style.border-color]="hovered===wf.id ? '#a855f7' : '#1e293b'">

          <!-- Card header -->
          <div style="display:flex; align-items:flex-start; gap:12px; margin-bottom:12px;">
            <div style="width:40px; height:40px; background:rgba(168,85,247,0.12); border-radius:10px;
                        display:flex; align-items:center; justify-content:center; flex-shrink:0;">
              <mat-icon style="color:#a855f7; font-size:20px; width:20px; height:20px;">account_tree</mat-icon>
            </div>
            <div style="flex:1; min-width:0;">
              <div style="color:#f1f5f9; font-weight:600; font-size:15px;
                          white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ wf.name }}</div>
              <div style="color:#475569; font-size:12px; margin-top:2px;">
                {{ wf.node_count }} nodes ·
                <span [style.color]="wf.status==='active' ? '#10b981' : '#64748b'">{{ wf.status }}</span>
              </div>
            </div>
            <!-- ⋮ menu -->
            <button [matMenuTriggerFor]="wfMenu" (click)="$event.stopPropagation()"
                    style="background:none; border:none; color:#475569; cursor:pointer; padding:4px; border-radius:6px;">
              <mat-icon style="font-size:18px; width:18px; height:18px;">more_vert</mat-icon>
            </button>
            <mat-menu #wfMenu="matMenu">
              <button mat-menu-item (click)="openBuilder(wf.id)"><mat-icon>edit</mat-icon> Edit</button>
              <button mat-menu-item (click)="openRunDialog(wf)">
                <mat-icon style="color:#10b981;">play_arrow</mat-icon>
                <span style="color:#10b981;">Run</span>
              </button>
              <button mat-menu-item (click)="deleteWorkflow(wf, $event)">
                <mat-icon style="color:#ef4444;">delete</mat-icon>
                <span style="color:#ef4444;">Delete</span>
              </button>
            </mat-menu>
          </div>

          <p *ngIf="wf.description"
             style="color:#64748b; font-size:13px; margin:0 0 14px; overflow:hidden;
                    display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">
            {{ wf.description }}
          </p>

          <!-- Actions -->
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button (click)="openRunDialog(wf)"
                    style="display:inline-flex; align-items:center; gap:6px; padding:6px 12px;
                           background:rgba(16,185,129,0.1); color:#6ee7b7;
                           border:1px solid rgba(16,185,129,0.25); border-radius:6px;
                           font-size:12px; font-weight:500; cursor:pointer;">
              <mat-icon style="font-size:14px; width:14px; height:14px;">play_arrow</mat-icon>
              Run
            </button>
            <a [routerLink]="['/workflows', wf.id, 'edit']"
               style="display:inline-flex; align-items:center; gap:6px; padding:6px 12px;
                      background:#1e293b; color:#94a3b8; border:1px solid #334155;
                      border-radius:6px; font-size:12px; font-weight:500; text-decoration:none;">
              <mat-icon style="font-size:14px; width:14px; height:14px;">edit</mat-icon>
              Edit
            </a>
            <button (click)="deleteWorkflow(wf, $event)"
                    style="display:inline-flex; align-items:center; gap:6px; padding:6px 12px;
                           background:rgba(239,68,68,0.08); color:#f87171;
                           border:1px solid rgba(239,68,68,0.2); border-radius:6px;
                           font-size:12px; font-weight:500; cursor:pointer;">
              <mat-icon style="font-size:14px; width:14px; height:14px;">delete</mat-icon>
              Delete
            </button>
          </div>
        </div>
      </div>

      <!-- ── Run Input Dialog (shared with all Run buttons) ── -->
      <div *ngIf="runDialogWf"
           style="position:fixed; inset:0; background:rgba(0,0,0,0.7); z-index:1000;
                  display:flex; align-items:center; justify-content:center;"
           (click)="cancelRun()">
        <div style="background:#0f172a; border:1px solid #334155; border-radius:16px;
                    padding:28px; width:520px; max-width:90vw;"
             (click)="$event.stopPropagation()">

          <div style="display:flex; align-items:center; gap:10px; margin-bottom:6px;">
            <mat-icon style="color:#3b82f6; font-size:20px; width:20px; height:20px;">play_circle</mat-icon>
            <h2 style="margin:0; color:#f1f5f9; font-size:17px; font-weight:700;">
              Run: {{ runDialogWf.name }}
            </h2>
          </div>
          <p style="color:#64748b; font-size:13px; margin:0 0 16px;">
            Enter the topic or question for this workflow run.
          </p>

          <!-- Suggested questions -->
          <div *ngIf="getSuggestions(runDialogWf).length" style="margin-bottom:14px;">
            <p style="color:#475569; font-size:11px; text-transform:uppercase;
                       letter-spacing:0.05em; margin:0 0 8px;">Try one of these</p>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <button *ngFor="let s of getSuggestions(runDialogWf)"
                      (click)="runInput = s"
                      style="text-align:left; padding:8px 12px; background:#1e293b;
                             border:1px solid #334155; border-radius:8px; color:#cbd5e1;
                             font-size:12px; cursor:pointer; line-height:1.4; transition:border-color 0.12s;"
                      [style.border-color]="runInput===s ? '#3b82f6' : '#334155'"
                      [style.color]="runInput===s ? '#60a5fa' : '#cbd5e1'"
                      [style.background]="runInput===s ? 'rgba(59,130,246,0.08)' : '#1e293b'">
                {{ s }}
              </button>
            </div>
          </div>

          <label style="color:#94a3b8; font-size:11px; text-transform:uppercase;
                         letter-spacing:0.05em; display:block; margin-bottom:6px;">
            Or type your own
          </label>
          <textarea
            [(ngModel)]="runInput"
            rows="3"
            [placeholder]="getSuggestions(runDialogWf)[0] || 'Enter your topic or question…'"
            (keydown.control.enter)="confirmRun()"
            (keydown.meta.enter)="confirmRun()"
            style="width:100%; padding:10px 12px; background:#1e293b; border:1px solid #334155;
                   border-radius:8px; color:#f1f5f9; font-size:14px; resize:vertical;
                   outline:none; box-sizing:border-box; font-family:inherit; line-height:1.5;">
          </textarea>
          <p style="color:#334155; font-size:11px; margin:4px 0 16px;">Ctrl+Enter / ⌘+Enter to run</p>

          <div style="display:flex; gap:10px; justify-content:flex-end;">
            <button (click)="cancelRun()"
                    style="padding:8px 18px; background:#1e293b; color:#94a3b8; border:1px solid #334155;
                           border-radius:8px; font-size:13px; cursor:pointer;">
              Cancel
            </button>
            <button (click)="confirmRun()" [disabled]="!runInput.trim() || executing"
                    style="display:inline-flex; align-items:center; gap:6px; padding:8px 20px;
                           background:#2563eb; color:#fff; border:none; border-radius:8px;
                           font-size:13px; font-weight:600; cursor:pointer;"
                    [style.opacity]="!runInput.trim() || executing ? '0.5' : '1'">
              <mat-spinner *ngIf="executing" diameter="14" style="display:inline-block;"></mat-spinner>
              <mat-icon *ngIf="!executing" style="font-size:16px; width:16px; height:16px;">play_arrow</mat-icon>
              {{ executing ? 'Starting…' : 'Run Workflow' }}
            </button>
          </div>
        </div>
      </div>

    </div>
  `,
})
export class WorkflowListComponent implements OnInit {
  workflows: any[] = [];
  loading = true;
  hovered: string | null = null;

  // Run dialog state
  runDialogWf: any = null;
  runInput = '';
  executing = false;

  constructor(private api: ApiService, private router: Router, private snack: MatSnackBar) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.api.get<any>('/workflows').subscribe({
      next: r => { this.workflows = r.data; this.loading = false; },
      error: () => this.loading = false,
    });
  }

  openBuilder(id: string): void { this.router.navigate(['/workflows', id, 'edit']); }

  openRunDialog(wf: any): void {
    this.runDialogWf = wf;
    this.runInput = '';
    this.executing = false;
    // Focus textarea after dialog renders
    setTimeout(() => {
      const el = document.querySelector('textarea') as HTMLTextAreaElement;
      if (el) el.focus();
    }, 50);
  }

  cancelRun(): void {
    this.runDialogWf = null;
    this.runInput = '';
    this.executing = false;
  }

  confirmRun(): void {
    if (!this.runInput.trim() || !this.runDialogWf || this.executing) return;
    const query = this.runInput.trim();
    const wfId  = this.runDialogWf.id;
    const wfName = this.runDialogWf.name;
    this.executing = true;

    this.api.post<any>(`/workflows/${wfId}/execute`, {
      input: { query, topic: query }
    }).subscribe({
      next: r => {
        this.executing = false;
        this.cancelRun();
        this.snack.open(`"${wfName}" started — watch it live!`, '✕', { duration: 2000 });
        this.router.navigate(['/executions', r.data.execution_id]);
      },
      error: err => {
        this.executing = false;
        this.snack.open(err.error?.error?.message || 'Failed to start execution', '✕', { duration: 3000 });
      },
    });
  }

  getSuggestions(wf: any): string[] {
    const name = (wf?.name || '').toLowerCase();
    const id   = (wf?.template_id || '').toLowerCase();

    if (name.includes('research') || id.includes('research')) {
      return [
        'What are the latest breakthroughs in AI agents in 2025?',
        'Compare the top 5 open-source LLM frameworks released in 2024',
        'What is the current state of quantum computing commercialisation?',
        'Summarise recent developments in autonomous AI systems',
      ];
    }
    if (name.includes('review') || name.includes('quality') || name.includes('loop') || id.includes('quality')) {
      return [
        'Write a blog post about why multi-agent AI is the future of software',
        'Write an article on the impact of AI on software engineering jobs',
        'Draft a piece on the business case for adopting AI agents in enterprise',
        'Write a short article on why Python dominates AI development in 2025',
      ];
    }
    if (name.includes('support') || name.includes('bot') || name.includes('customer') || id.includes('support')) {
      return [
        'I\'m getting a 401 Unauthorized error when calling the API with a valid token',
        'My webhook isn\'t receiving events after deploying to production',
        'What plans do you offer and what\'s included in the enterprise tier?',
        'How do I export all my data from the platform?',
      ];
    }
    // Generic fallback — shown for custom workflows
    return [
      'What are the most important AI agent frameworks released in 2025?',
      'Explain the key differences between LangChain, CrewAI, and AutoGen',
      'Write a short report on the current state of generative AI in enterprise',
    ];
  }

  deleteWorkflow(wf: any, e: Event): void {
    e.stopPropagation();
    if (!confirm(`Delete "${wf.name}"?\n\nThis will also delete all execution history. This cannot be undone.`)) return;
    this.api.delete<void>(`/workflows/${wf.id}`).subscribe({
      next: () => { this.snack.open(`"${wf.name}" deleted`, '✕', { duration: 2000 }); this.workflows = this.workflows.filter(w => w.id !== wf.id); },
      error: () => this.snack.open('Failed to delete', '✕', { duration: 3000 }),
    });
  }
}
