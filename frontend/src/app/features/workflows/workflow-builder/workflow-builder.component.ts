// ============================================================
// JUNO — Workflow Builder Component
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, takeUntil } from 'rxjs';
import { WorkflowCanvasComponent } from './canvas/workflow-canvas.component';
import { WorkflowCanvasService, CanvasNode } from './canvas/workflow-canvas.service';
import { ApiService } from '../../../core/services/api.service';

const PALETTE = [
  { type: 'trigger',   label: 'Trigger',   icon: 'play_circle',  color: '#10b981', desc: 'Start point' },
  { type: 'agent',     label: 'Agent',     icon: 'smart_toy',    color: '#3b82f6', desc: 'AI agent node' },
  { type: 'condition', label: 'Condition', icon: 'device_hub',   color: '#f59e0b', desc: 'Branch / route' },
  { type: 'output',    label: 'Output',    icon: 'flag',         color: '#a855f7', desc: 'End / result' },
];

@Component({
  selector: 'app-workflow-builder',
  standalone: true,
  imports: [
    CommonModule, RouterModule, FormsModule,
    MatIconModule, MatMenuModule, MatProgressSpinnerModule,
    WorkflowCanvasComponent,
  ],
  template: `
    <div style="display:flex; flex-direction:column; height:100vh; background:#030712; overflow:hidden;">

      <!-- ── Top toolbar ─────────────────────────────────── -->
      <div style="display:flex; align-items:center; gap:10px; padding:0 16px; height:52px; background:#0f172a; border-bottom:1px solid #1e293b; flex-shrink:0;">

        <a routerLink="/workflows"
           style="display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#94a3b8; text-decoration:none; flex-shrink:0;">
          <mat-icon style="font-size:16px; width:16px; height:16px;">arrow_back</mat-icon>
        </a>

        <!-- Workflow name -->
        <input [(ngModel)]="workflowName"
               placeholder="Workflow name…"
               style="background:transparent; border:none; outline:none; color:#f1f5f9; font-weight:600; font-size:15px; width:220px;"
               (blur)="onNameBlur()">

        <!-- Dirty indicator -->
        <span *ngIf="isDirty"
              style="width:7px; height:7px; background:#f59e0b; border-radius:50%; flex-shrink:0;"
              title="Unsaved changes"></span>

        <div style="flex:1;"></div>

        <!-- Templates -->
        <button [matMenuTriggerFor]="templateMenu"
                style="display:inline-flex; align-items:center; gap:6px; padding:6px 12px; background:#1e293b; color:#94a3b8; border:1px solid #334155; border-radius:6px; font-size:13px; cursor:pointer;">
          <mat-icon style="font-size:16px; width:16px; height:16px;">library_books</mat-icon>
          Templates
        </button>
        <mat-menu #templateMenu="matMenu">
          <button mat-menu-item *ngFor="let t of templates" (click)="loadTemplate(t)"
                  style="font-size:13px;">
            {{ t.name }}
          </button>
          <button mat-menu-item *ngIf="!templates.length" disabled style="font-size:12px; color:#64748b;">
            Loading…
          </button>
        </mat-menu>

        <!-- Save -->
        <button (click)="save()" [disabled]="saving"
                style="display:inline-flex; align-items:center; gap:6px; padding:6px 14px; background:#1e293b; color:#cbd5e1; border:1px solid #334155; border-radius:6px; font-size:13px; cursor:pointer;"
                [style.opacity]="saving ? '0.6' : '1'">
          <mat-spinner *ngIf="saving" diameter="14" style="display:inline-block;"></mat-spinner>
          <mat-icon *ngIf="!saving" style="font-size:16px; width:16px; height:16px;">save</mat-icon>
          {{ saving ? 'Saving…' : 'Save' }}
        </button>

        <!-- Run -->
        <button (click)="execute()" [disabled]="executing"
                style="display:inline-flex; align-items:center; gap:6px; padding:6px 16px; background:#2563eb; color:#fff; border:none; border-radius:6px; font-size:13px; font-weight:600; cursor:pointer; transition:background 0.15s;"
                [style.opacity]="executing ? '0.6' : '1'">
          <mat-spinner *ngIf="executing" diameter="14" style="display:inline-block;"></mat-spinner>
          <mat-icon *ngIf="!executing" style="font-size:16px; width:16px; height:16px;">play_arrow</mat-icon>
          {{ executing ? 'Starting…' : 'Run' }}
        </button>
      </div>

      <!-- ── Input Dialog (overlay) ───────────────────────── -->
      <div *ngIf="showInputDialog"
           style="position:fixed; inset:0; background:rgba(0,0,0,0.7); z-index:1000;
                  display:flex; align-items:center; justify-content:center;"
           (click)="cancelExecute()">
        <div style="background:#0f172a; border:1px solid #334155; border-radius:16px;
                    padding:28px; width:520px; max-width:90vw;"
             (click)="$event.stopPropagation()">

          <div style="display:flex; align-items:center; gap:10px; margin-bottom:6px;">
            <mat-icon style="color:#3b82f6; font-size:20px; width:20px; height:20px;">play_circle</mat-icon>
            <h2 style="margin:0; color:#f1f5f9; font-size:17px; font-weight:700;">Run Workflow</h2>
          </div>
          <p style="color:#64748b; font-size:13px; margin:0 0 16px;">
            Enter the topic or question. The first agent will receive this as its input.
          </p>

          <!-- Suggested questions based on workflow name -->
          <div *ngIf="suggestions.length" style="margin-bottom:14px;">
            <p style="color:#475569; font-size:11px; text-transform:uppercase;
                       letter-spacing:0.05em; margin:0 0 8px;">Try one of these</p>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <button *ngFor="let s of suggestions"
                      (click)="executionInput = s"
                      style="text-align:left; padding:8px 12px; background:#1e293b;
                             border:1px solid #334155; border-radius:8px; color:#cbd5e1;
                             font-size:12px; cursor:pointer; line-height:1.4; transition:border-color 0.12s;"
                      [style.border-color]="executionInput===s ? '#3b82f6' : '#334155'"
                      [style.color]="executionInput===s ? '#60a5fa' : '#cbd5e1'"
                      [style.background]="executionInput===s ? 'rgba(59,130,246,0.08)' : '#1e293b'">
                {{ s }}
              </button>
            </div>
          </div>

          <label style="color:#94a3b8; font-size:11px; text-transform:uppercase;
                         letter-spacing:0.05em; display:block; margin-bottom:6px;">
            Or type your own
          </label>
          <textarea
            [(ngModel)]="executionInput"
            rows="3"
            [placeholder]="suggestions[0] || 'Enter your topic or question…'"
            autofocus
            (keydown.control.enter)="confirmExecute()"
            (keydown.meta.enter)="confirmExecute()"
            style="width:100%; padding:10px 12px; background:#1e293b; border:1px solid #334155;
                   border-radius:8px; color:#f1f5f9; font-size:14px; resize:vertical;
                   outline:none; box-sizing:border-box; font-family:inherit; line-height:1.5;">
          </textarea>
          <p style="color:#334155; font-size:11px; margin:4px 0 16px;">
            Ctrl+Enter / ⌘+Enter to run
          </p>

          <div style="display:flex; gap:10px; justify-content:flex-end;">
            <button (click)="cancelExecute()"
                    style="padding:8px 18px; background:#1e293b; color:#94a3b8; border:1px solid #334155;
                           border-radius:8px; font-size:13px; cursor:pointer;">
              Cancel
            </button>
            <button (click)="confirmExecute()"
                    [disabled]="!executionInput.trim()"
                    style="display:inline-flex; align-items:center; gap:6px; padding:8px 20px;
                           background:#2563eb; color:#fff; border:none; border-radius:8px;
                           font-size:13px; font-weight:600; cursor:pointer;"
                    [style.opacity]="!executionInput.trim() ? '0.5' : '1'">
              <mat-icon style="font-size:16px; width:16px; height:16px;">play_arrow</mat-icon>
              Run Workflow
            </button>
          </div>
        </div>
      </div>

      <!-- ── Body: palette + canvas + inspector ────────────── -->
      <div style="display:flex; flex:1; overflow:hidden; min-height:0;">

        <!-- Left: Node palette -->
        <div style="width:168px; flex-shrink:0; background:#0f172a; border-right:1px solid #1e293b; padding:12px 8px; overflow-y:auto;">
          <p style="color:#475569; font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:0.08em; margin:0 0 10px 4px;">Add Node</p>

          <div *ngFor="let item of palette"
               style="display:flex; align-items:center; gap:10px; padding:10px 10px; margin-bottom:6px; background:#1e293b; border:1px solid #334155; border-radius:8px; cursor:pointer; transition:border-color 0.12s, background 0.12s;"
               (mouseenter)="hoveredPalette=item.type" (mouseleave)="hoveredPalette=null"
               [style.border-color]="hoveredPalette===item.type ? item.color : '#334155'"
               [style.background]="hoveredPalette===item.type ? 'rgba(255,255,255,0.04)' : '#1e293b'"
               (click)="addNode(item.type)">
            <mat-icon [style.color]="item.color" style="font-size:18px; width:18px; height:18px; flex-shrink:0;">{{ item.icon }}</mat-icon>
            <div>
              <div style="color:#e2e8f0; font-size:12px; font-weight:600; line-height:1.3;">{{ item.label }}</div>
              <div style="color:#475569; font-size:10px; margin-top:1px;">{{ item.desc }}</div>
            </div>
          </div>

          <!-- Canvas hints -->
          <div style="margin-top:16px; padding:10px; background:#0a1628; border-radius:8px; border:1px solid #1e293b;">
            <p style="color:#334155; font-size:10px; line-height:1.5; margin:0;">
              <strong style="color:#475569;">Drag</strong> to move nodes<br>
              <strong style="color:#475569;">Port →</strong> drag to connect<br>
              <strong style="color:#475569;">Click</strong> node to inspect<br>
              <strong style="color:#475569;">Del</strong> to remove selected
            </p>
          </div>
        </div>

        <!-- Centre: Canvas (fills remaining space) -->
        <div style="flex:1; min-width:0; position:relative;">
          <app-workflow-canvas #canvas></app-workflow-canvas>
        </div>

        <!-- Right: Inspector panel (shows when node is selected) -->
        <div *ngIf="selectedNode"
             style="width:220px; flex-shrink:0; background:#0f172a; border-left:1px solid #1e293b; padding:16px; overflow-y:auto;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px;">
            <span style="color:#e2e8f0; font-weight:600; font-size:13px;">Node Inspector</span>
            <button (click)="canvasSvc.selectNode(null)"
                    style="background:none; border:none; color:#475569; cursor:pointer; padding:2px; border-radius:4px;">
              <mat-icon style="font-size:16px; width:16px; height:16px;">close</mat-icon>
            </button>
          </div>

          <!-- Label -->
          <div style="margin-bottom:12px;">
            <label style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:4px;">Label</label>
            <input [value]="selectedNode.label"
                   (change)="updateLabel($event)"
                   style="width:100%; padding:7px 10px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#f1f5f9; font-size:13px; outline:none; box-sizing:border-box;">
          </div>

          <!-- Agent selector (only for agent nodes) -->
          <div *ngIf="selectedNode.type === 'agent'" style="margin-bottom:12px;">
            <label style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:4px;">Assigned Agent</label>
            <select [value]="selectedNode.config['agentId'] || ''"
                    (change)="updateAgentId($any($event.target).value)"
                    style="width:100%; padding:7px 10px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#f1f5f9; font-size:13px; outline:none; box-sizing:border-box; cursor:pointer;">
              <option value="" style="background:#1e293b;">— select agent —</option>
              <option *ngFor="let a of agents" [value]="a.id" style="background:#1e293b;">
                {{ a.name }} ({{ a.model }})
              </option>
            </select>
            <p *ngIf="!agents.length" style="color:#475569; font-size:11px; margin:4px 0 0;">
              No agents yet — create one first
            </p>
          </div>

          <!-- Condition expression (only for condition nodes) -->
          <div *ngIf="selectedNode.type === 'condition'" style="margin-bottom:12px;">
            <label style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:4px;">Condition Expression</label>
            <textarea [value]="selectedNode.config['expression'] || ''"
                      (change)="updateExpression($event)"
                      rows="3"
                      placeholder="e.g. state.metadata.score >= 7"
                      style="width:100%; padding:7px 10px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#f1f5f9; font-size:12px; font-family:monospace; outline:none; box-sizing:border-box; resize:vertical;">
            </textarea>
            <p style="color:#475569; font-size:10px; margin:4px 0 0; line-height:1.4;">
              JS expression evaluated against <code style="color:#60a5fa;">state.metadata</code>
            </p>
          </div>

          <!-- Max loop iterations (backward-edge nodes) -->
          <div *ngIf="selectedNode.type === 'agent' && isOnLoop(selectedNode)" style="margin-bottom:12px;">
            <label style="color:#f59e0b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:4px;">
              Max Loop Iterations
            </label>
            <input type="number" min="1" max="10"
                   [value]="selectedNode.config['maxLoopIterations'] || 3"
                   (change)="updateLoopMax($event)"
                   style="width:100%; padding:7px 10px; background:#1e293b; border:1px solid #f59e0b; border-radius:6px; color:#fde68a; font-size:13px; outline:none; box-sizing:border-box;">
            <p style="color:#475569; font-size:10px; margin:4px 0 0;">This node is on a feedback loop</p>
          </div>

          <!-- Node type badge -->
          <div style="padding:8px 10px; background:#0a1628; border-radius:6px; margin-bottom:12px;">
            <span style="color:#64748b; font-size:11px;">Type: </span>
            <span style="color:#cbd5e1; font-size:11px; text-transform:capitalize; font-weight:500;">{{ selectedNode.type }}</span>
          </div>

          <!-- Delete -->
          <button (click)="deleteSelected()"
                  style="display:flex; align-items:center; gap:6px; width:100%; padding:8px 12px; background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:6px; color:#f87171; font-size:13px; cursor:pointer; justify-content:center;">
            <mat-icon style="font-size:16px; width:16px; height:16px;">delete</mat-icon>
            Remove Node
          </button>
        </div>

        <!-- Right: Edge inspector (shows when edge is selected) -->
        <div *ngIf="selectedEdge && !selectedNode"
             style="width:220px; flex-shrink:0; background:#0f172a; border-left:1px solid #1e293b; padding:16px; overflow-y:auto;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px;">
            <span style="color:#e2e8f0; font-weight:600; font-size:13px;">Edge Inspector</span>
            <button (click)="canvasSvc.selectEdge(null)"
                    style="background:none; border:none; color:#475569; cursor:pointer; padding:2px;">
              <mat-icon style="font-size:16px; width:16px; height:16px;">close</mat-icon>
            </button>
          </div>

          <!-- Edge label -->
          <div style="margin-bottom:12px;">
            <label style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:4px;">Label</label>
            <input [value]="selectedEdge.label || ''"
                   (change)="updateEdgeLabel($event)"
                   placeholder="e.g. Technical / Pass"
                   style="width:100%; padding:7px 10px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#f1f5f9; font-size:13px; outline:none; box-sizing:border-box;">
          </div>

          <!-- Edge condition -->
          <div style="margin-bottom:12px;">
            <label style="color:#64748b; font-size:11px; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:4px;">Condition (optional)</label>
            <textarea [value]="selectedEdge.condition || ''"
                      (change)="updateEdgeCondition($event)"
                      rows="3"
                      placeholder="e.g. state.metadata.category === 'technical'"
                      style="width:100%; padding:7px 10px; background:#1e293b; border:1px solid #334155; border-radius:6px; color:#f1f5f9; font-size:12px; font-family:monospace; outline:none; box-sizing:border-box; resize:vertical;">
            </textarea>
          </div>

          <!-- Backward edge badge -->
          <div *ngIf="selectedEdge.isBackwardEdge"
               style="padding:8px 10px; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.3); border-radius:6px; margin-bottom:12px;">
            <span style="color:#fde68a; font-size:11px; font-weight:500;">Feedback loop (backward edge)</span>
          </div>

          <!-- Delete edge -->
          <button (click)="deleteSelected()"
                  style="display:flex; align-items:center; gap:6px; width:100%; padding:8px 12px; background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:6px; color:#f87171; font-size:13px; cursor:pointer; justify-content:center;">
            <mat-icon style="font-size:16px; width:16px; height:16px;">delete</mat-icon>
            Remove Edge
          </button>
        </div>

      </div>
    </div>
  `,
})
export class WorkflowBuilderComponent implements OnInit, OnDestroy {
  @ViewChild('canvas') canvasRef!: WorkflowCanvasComponent;

  workflowName = 'My Workflow';
  workflowId?: string;
  saving = false;
  executing = false;
  isDirty = false;
  templates: any[] = [];
  agents: any[] = [];
  palette = PALETTE;
  hoveredPalette: string | null = null;

  selectedNode: CanvasNode | null = null;
  selectedEdge: any | null = null;

  // Input dialog
  showInputDialog = false;
  executionInput = '';
  suggestions: string[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    public canvasSvc: WorkflowCanvasService,
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    private snack: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.canvasSvc.selectedNode$.pipe(takeUntil(this.destroy$)).subscribe(n => this.selectedNode = n);
    this.canvasSvc.selectedEdge$.pipe(takeUntil(this.destroy$)).subscribe(e => this.selectedEdge = e);
    this.canvasSvc.isDirty$.pipe(takeUntil(this.destroy$)).subscribe(d => this.isDirty = d);

    // Load templates
    this.api.get<any>('/workflows/templates').subscribe({
      next: r => this.templates = r.data || [],
    });

    // Load agents for the node inspector dropdown
    this.api.get<any>('/agents', { limit: 100 }).subscribe({
      next: r => this.agents = r.data || [],
    });

    // Load existing workflow if editing
    const id = this.route.snapshot.paramMap.get('id');
    if (id && id !== 'new') {
      this.workflowId = id;
      this.api.get<any>(`/workflows/${id}`).subscribe({
        next: r => {
          this.workflowName = r.data.name;
          this.canvasSvc.deserialize({
            nodes: r.data.nodes || [],
            edges: r.data.edges || [],
          });
          // Fit the loaded nodes into view after a short delay for render
          setTimeout(() => this.canvasRef?.fitView(), 150);
        },
        error: () => this.snack.open('Failed to load workflow', '✕', { duration: 3000 }),
      });
    }
  }

  addNode(type: string): void {
    // Place new nodes in a visible area (centre of view, offset for each)
    const offset = this.canvasSvc.nodes$.value.length * 220;
    const pos = { x: 80 + (offset % 660), y: 140 + Math.floor(offset / 660) * 150 };
    this.canvasSvc.addNode(type as any, pos);
  }

  onNameBlur(): void {
    if (this.workflowName.trim() === '') this.workflowName = 'My Workflow';
  }

  loadTemplate(template: any): void {
    if (this.isDirty) {
      const ok = confirm('Loading a template will replace your current canvas. Continue?');
      if (!ok) return;
    }

    // The list endpoint only returns summaries (no nodes/edges).
    // Fetch the full template definition before deserializing.
    this.api.get<any>(`/workflows/templates/${template.id}`).subscribe({
      next: r => {
        const full = r.data;
        this.workflowName = full.name;
        this.canvasSvc.deserialize({
          nodes: full.nodes || [],
          edges: full.edges || [],
        });
        // Reset workflowId — Save will create a new workflow
        this.workflowId = undefined;
        // Fit all template nodes into view after Angular renders them
        setTimeout(() => this.canvasRef?.fitView(), 200);
        this.snack.open(`Template "${full.name}" loaded — assign agents in the inspector`, '✕', { duration: 3000 });
      },
      error: () => {
        this.snack.open(`Failed to load template "${template.name}"`, '✕', { duration: 3000 });
      },
    });
  }

  save(): Promise<string | undefined> {
    return new Promise((resolve) => {
      this.saving = true;
      const { nodes, edges } = this.canvasSvc.serialize();
      const body = { name: this.workflowName.trim() || 'My Workflow', nodes, edges };

      const obs = this.workflowId
        ? this.api.put<any>(`/workflows/${this.workflowId}`, body)
        : this.api.post<any>('/workflows', body);

      obs.subscribe({
        next: r => {
          this.saving = false;
          this.workflowId = r.data.id;
          this.canvasSvc.isDirty$.next(false);
          this.snack.open('Workflow saved', '✕', { duration: 1500 });
          resolve(r.data.id);
        },
        error: err => {
          this.saving = false;
          this.snack.open(err.error?.error?.message || 'Save failed', '✕', { duration: 3000 });
          resolve(undefined);
        },
      });
    });
  }

  private _suggestionsFor(name: string): string[] {
    const n = name.toLowerCase();
    if (n.includes('research') || n.includes('report')) {
      return [
        'What are the latest breakthroughs in AI agents in 2025?',
        'Compare the top 5 open-source LLM frameworks released in 2024',
        'What is the current state of quantum computing commercialisation?',
        'Summarise recent advances in large language model reasoning',
      ];
    }
    if (n.includes('review') || n.includes('quality') || n.includes('loop')) {
      return [
        'Write a blog post about why multi-agent AI is the future of software',
        'Write an article on the impact of AI on software engineering jobs',
        'Draft a piece on the business case for adopting AI agents in enterprise',
        'Write a short article on why Python dominates AI development in 2025',
      ];
    }
    if (n.includes('support') || n.includes('bot') || n.includes('customer')) {
      return [
        'I\'m getting a 401 error when calling the API with a valid token',
        'My webhook isn\'t receiving events after deploying to production',
        'What plans do you offer and what\'s included in enterprise?',
        'How do I export all my data from the platform?',
      ];
    }
    return [
      'What are the most important AI trends to watch in 2025?',
      'Explain the key differences between LangChain, CrewAI, and AutoGen',
      'Write a short report on the current state of generative AI in enterprise',
    ];
  }

  /** Step 1: Show the input dialog with suggestions for this workflow. */
  execute(): void {
    this.suggestions = this._suggestionsFor(this.workflowName);
    this.showInputDialog = true;
    if (!this.executionInput) this.executionInput = '';
  }

  cancelExecute(): void {
    this.showInputDialog = false;
  }

  /** Step 2: Called when the user submits the input dialog. */
  async confirmExecute(): Promise<void> {
    this.showInputDialog = false;

    // Auto-save if needed before executing
    if (!this.workflowId || this.isDirty) {
      const savedId = await this.save();
      if (!savedId) return;
    }

    const query = this.executionInput.trim() || 'Execute the workflow';
    this.executing = true;

    this.api.post<any>(`/workflows/${this.workflowId}/execute`, {
      input: { query, topic: query }   // pass as both 'query' and 'topic'
    }).subscribe({
      next: r => {
        this.executing = false;
        this.executionInput = '';
        this.snack.open('Execution started — watch it live!', '✕', { duration: 2000 });
        this.router.navigate(['/executions', r.data.execution_id]);
      },
      error: err => {
        this.executing = false;
        this.snack.open(err.error?.error?.message || 'Execution failed to start', '✕', { duration: 3000 });
      },
    });
  }

  deleteSelected(): void {
    if (this.selectedNode) {
      this.canvasSvc.removeNode(this.selectedNode.id);
    } else if (this.selectedEdge) {
      this.canvasSvc.removeEdge(this.selectedEdge.id);
    }
  }

  isOnLoop(node: CanvasNode): boolean {
    return this.canvasSvc.edges$.value.some(
      e => e.isBackwardEdge && e.target === node.id
    );
  }

  // Inspector updates
  updateLabel(event: Event): void {
    if (this.selectedNode)
      this.canvasSvc.updateNodeConfig(this.selectedNode.id, {
        label: (event.target as HTMLInputElement).value,
      });
  }

  updateAgentId(agentId: string): void {
    if (!this.selectedNode) return;
    const agent = this.agents.find(a => a.id === agentId);
    this.canvasSvc.updateNodeConfig(this.selectedNode.id, {
      label: agent?.name || this.selectedNode.label,
      config: { ...this.selectedNode.config, agentId, agentName: agent?.name },
    });
  }

  updateExpression(event: Event): void {
    if (this.selectedNode)
      this.canvasSvc.updateNodeConfig(this.selectedNode.id, {
        config: { ...this.selectedNode.config, expression: (event.target as HTMLTextAreaElement).value },
      });
  }

  updateLoopMax(event: Event): void {
    if (this.selectedNode) {
      const val = parseInt((event.target as HTMLInputElement).value, 10);
      this.canvasSvc.updateNodeConfig(this.selectedNode.id, {
        config: { ...this.selectedNode.config, maxLoopIterations: val },
      });
    }
  }

  updateEdgeLabel(event: Event): void {
    if (this.selectedEdge)
      this.canvasSvc.updateEdge(this.selectedEdge.id, {
        label: (event.target as HTMLInputElement).value,
      });
  }

  updateEdgeCondition(event: Event): void {
    if (this.selectedEdge)
      this.canvasSvc.updateEdge(this.selectedEdge.id, {
        condition: (event.target as HTMLTextAreaElement).value,
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.canvasSvc.clear(); // clear state when leaving builder
  }
}
