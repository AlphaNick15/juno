// ============================================================
// JUNO — Agent Form Component (8-tab wizard)
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, FormArray, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { MatTabsModule } from '@angular/material/tabs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgentsApiService } from '../services/agents-api.service';
import { ApiService } from '../../../core/services/api.service';

const TOOL_OPTIONS = [
  { id: 'web_search',    label: 'Web Search',    desc: 'Search the web for current information', icon: 'search' },
  { id: 'calculator',   label: 'Calculator',    desc: 'Evaluate math expressions safely',        icon: 'calculate' },
  { id: 'http_request', label: 'HTTP Request',  desc: 'Call external APIs (allowlisted)',        icon: 'http' },
  { id: 'code_executor',label: 'Code Executor', desc: 'Run Python code in a sandbox',            icon: 'code' },
  { id: 'file_reader',  label: 'File Reader',   desc: 'Read uploaded text files',               icon: 'description' },
];

@Component({
  selector: 'app-agent-form',
  standalone: true,
  imports: [
    CommonModule, RouterModule, ReactiveFormsModule, FormsModule,
    MatTabsModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatCheckboxModule, MatButtonModule, MatIconModule,
    MatSlideToggleModule, MatProgressSpinnerModule,
  ],
  template: `
    <div style="padding:32px; background:#030712; min-height:100vh;">

      <!-- Header -->
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:28px;">
        <a routerLink="/agents"
           style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; background:#1e293b; border:1px solid #334155; border-radius:8px; color:#94a3b8; cursor:pointer; text-decoration:none;">
          <mat-icon style="font-size:18px; width:18px; height:18px;">arrow_back</mat-icon>
        </a>
        <div>
          <h1 style="margin:0; font-size:22px; font-weight:700; color:#f1f5f9;">
            {{ isEdit ? 'Edit Agent' : 'Create Agent' }}
          </h1>
          <p style="margin:3px 0 0; color:#64748b; font-size:13px;">Configure all aspects of your AI agent</p>
        </div>
      </div>

      <!-- Spinner -->
      <div *ngIf="loading" style="display:flex; justify-content:center; padding:80px 0;">
        <mat-spinner diameter="40"></mat-spinner>
      </div>

      <!-- Form -->
      <form *ngIf="!loading" [formGroup]="form" (ngSubmit)="submit()">
        <div style="background:#0f172a; border:1px solid #1e293b; border-radius:12px; overflow:hidden;">
          <mat-tab-group animationDuration="200ms">

            <!-- ── Tab 1: Basic ─────────────────────────── -->
            <mat-tab label="Basic">
              <div style="padding:24px; display:flex; flex-direction:column; gap:16px;">

                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Agent Name</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. Web Researcher">
                  <mat-error>Name is required</mat-error>
                </mat-form-field>

                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Role</mat-label>
                  <input matInput formControlName="role" placeholder="e.g. Senior Research Analyst">
                </mat-form-field>

                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Personality</mat-label>
                  <input matInput formControlName="personality"
                         placeholder="e.g. Professional and concise, always cites sources">
                  <mat-hint>Tone/style descriptor — prepended to system prompt at runtime</mat-hint>
                </mat-form-field>

                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>System Prompt</mat-label>
                  <textarea matInput formControlName="system_prompt" rows="5"
                            placeholder="You are an expert research analyst..."></textarea>
                </mat-form-field>

                <!-- Model picker -->
                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Model</mat-label>
                  <mat-select formControlName="model">
                    <mat-optgroup label="OpenAI" *ngIf="openAIModels.length">
                      <mat-option *ngFor="let m of openAIModels" [value]="m.id" [disabled]="!m.available">
                        <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">
                          <span>{{ m.display_name }}</span>
                          <span style="font-size:11px; color:#64748b; margin-left:12px;">
                            &#36;{{ m.input_cost }}/1K{{ !m.available ? ' — key missing' : '' }}
                          </span>
                        </div>
                      </mat-option>
                    </mat-optgroup>
                    <mat-optgroup label="Anthropic" *ngIf="anthropicModels.length">
                      <mat-option *ngFor="let m of anthropicModels" [value]="m.id" [disabled]="!m.available">
                        <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">
                          <span>{{ m.display_name }}</span>
                          <span style="font-size:11px; color:#64748b; margin-left:12px;">
                            &#36;{{ m.input_cost }}/1K{{ !m.available ? ' — key missing' : '' }}
                          </span>
                        </div>
                      </mat-option>
                    </mat-optgroup>
                  </mat-select>
                </mat-form-field>
              </div>
            </mat-tab>

            <!-- ── Tab 2: Tools ─────────────────────────── -->
            <mat-tab label="Tools">
              <div style="padding:24px;">
                <p style="margin:0 0 16px; color:#94a3b8; font-size:13px;">Select tools available to this agent during execution</p>
                <div style="display:flex; flex-direction:column; gap:10px;">
                  <div *ngFor="let tool of toolOptions"
                       style="display:flex; align-items:center; gap:14px; padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px; cursor:pointer; transition:border-color 0.15s;"
                       [style.border-color]="isToolSelected(tool.id) ? '#3b82f6' : '#334155'"
                       [style.background]="isToolSelected(tool.id) ? 'rgba(59,130,246,0.08)' : '#1e293b'"
                       (click)="toggleTool(tool.id)">
                    <div style="width:36px; height:36px; background:rgba(59,130,246,0.15); border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                      <mat-icon style="color:#3b82f6; font-size:18px; width:18px; height:18px;">{{ tool.icon }}</mat-icon>
                    </div>
                    <div style="flex:1;">
                      <div style="color:#e2e8f0; font-weight:500; font-size:14px;">{{ tool.label }}</div>
                      <div style="color:#64748b; font-size:12px; margin-top:2px;">{{ tool.desc }}</div>
                    </div>
                    <div style="width:20px; height:20px; border-radius:4px; border:2px solid; display:flex; align-items:center; justify-content:center; flex-shrink:0; transition:all 0.15s;"
                         [style.border-color]="isToolSelected(tool.id) ? '#3b82f6' : '#475569'"
                         [style.background]="isToolSelected(tool.id) ? '#3b82f6' : 'transparent'">
                      <mat-icon *ngIf="isToolSelected(tool.id)" style="color:#fff; font-size:14px; width:14px; height:14px;">check</mat-icon>
                    </div>
                  </div>
                </div>
              </div>
            </mat-tab>

            <!-- ── Tab 3: Memory ─────────────────────────── -->
            <mat-tab label="Memory">
              <div style="padding:24px; display:flex; flex-direction:column; gap:16px;" formGroupName="memory_config">
                <div style="display:flex; align-items:center; justify-content:space-between; padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px;">
                  <div>
                    <div style="color:#e2e8f0; font-weight:500; font-size:14px;">Enable Persistent Memory</div>
                    <div style="color:#64748b; font-size:12px; margin-top:2px;">Agent remembers context across sessions</div>
                  </div>
                  <mat-slide-toggle formControlName="enabled" color="primary"></mat-slide-toggle>
                </div>
                <div *ngIf="form.get('memory_config.enabled')?.value" style="display:flex; flex-direction:column; gap:14px;">
                  <mat-form-field appearance="outline" style="width:100%;">
                    <mat-label>Memory Type</mat-label>
                    <mat-select formControlName="type">
                      <mat-option value="session">Session — cleared after each run</mat-option>
                      <mat-option value="persistent">Persistent — survives across sessions</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <div style="padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px;">
                    <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                      <span style="color:#94a3b8; font-size:13px;">Max Context Tokens</span>
                      <span style="color:#e2e8f0; font-weight:600; font-size:13px;">{{ form.get('memory_config.max_context_tokens')?.value | number }}</span>
                    </div>
                    <input type="range" min="512" max="16384" step="512"
                           formControlName="max_context_tokens"
                           style="width:100%; accent-color:#3b82f6;">
                  </div>
                </div>
              </div>
            </mat-tab>

            <!-- ── Tab 4: Channels ───────────────────────── -->
            <mat-tab label="Channels">
              <div style="padding:24px; display:flex; flex-direction:column; gap:12px;">

                <!-- Mock channel notice -->
                <div style="display:flex; align-items:flex-start; gap:12px; padding:14px 16px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.3); border-radius:10px;">
                  <mat-icon style="color:#10b981; font-size:20px; width:20px; height:20px; flex-shrink:0; margin-top:2px;">check_circle</mat-icon>
                  <div>
                    <div style="color:#6ee7b7; font-weight:600; font-size:14px;">Mock Channel — Always Active</div>
                    <p style="color:#94a3b8; font-size:12px; margin:4px 0 0; line-height:1.5;">
                      Use "Send Test Message" on the agent detail page. Works offline — no external service needed.
                    </p>
                  </div>
                </div>

                <!-- WhatsApp -->
                <div style="padding:16px; background:#1e293b; border:1px solid #334155; border-radius:10px;"
                     [style.border-color]="connectWa ? '#25D366' : '#334155'"
                     [style.background]="connectWa ? 'rgba(37,211,102,0.05)' : '#1e293b'">
                  <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;">
                    <mat-icon style="color:#25D366; font-size:22px; width:22px; height:22px;">phone_iphone</mat-icon>
                    <div style="flex:1;">
                      <div style="color:#e2e8f0; font-weight:600; font-size:14px;">WhatsApp</div>
                      <div style="color:#64748b; font-size:11px;">QR code scan — no Meta Business account needed</div>
                    </div>
                    <mat-slide-toggle [(ngModel)]="connectWa" [ngModelOptions]="{standalone:true}"
                                      color="primary"></mat-slide-toggle>
                  </div>
                  <p *ngIf="!connectWa" style="color:#64748b; font-size:13px; margin:0;">
                    Toggle on to register a WhatsApp channel automatically when the agent is saved.
                    You'll scan the QR code on the next screen.
                  </p>
                  <p *ngIf="connectWa && !isEdit"
                     style="color:#6ee7b7; font-size:13px; margin:0; display:flex; align-items:center; gap:6px;">
                    <mat-icon style="font-size:15px; width:15px; height:15px; color:#10b981;">check_circle</mat-icon>
                    WhatsApp channel will be registered after saving — QR appears on the next screen.
                  </p>
                  <p *ngIf="connectWa && isEdit"
                     style="color:#94a3b8; font-size:13px; margin:0;">
                    Manage the WhatsApp connection from the agent detail page.
                  </p>
                </div>
              </div>
            </mat-tab>

            <!-- ── Tab 5: Guardrails ─────────────────────── -->
            <mat-tab label="Guardrails">
              <div style="padding:24px; display:flex; flex-direction:column; gap:14px;" formGroupName="guardrails">
                <div style="display:flex; align-items:center; justify-content:space-between; padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px;">
                  <div>
                    <div style="color:#e2e8f0; font-weight:500; font-size:14px;">Content Filter</div>
                    <div style="color:#64748b; font-size:12px; margin-top:2px;">Block harmful or inappropriate content</div>
                  </div>
                  <mat-slide-toggle formControlName="content_filter_enabled" color="primary"></mat-slide-toggle>
                </div>
                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Max Cost Per Run (USD)</mat-label>
                  <input matInput type="number" formControlName="max_cost_per_run_usd" min="0.01" max="100" step="0.10">
                  <mat-hint>Execution stops automatically if cost exceeds this limit</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Rate Limit (requests/min)</mat-label>
                  <input matInput type="number" formControlName="rate_limit_rpm" min="1" max="1000">
                </mat-form-field>
              </div>
            </mat-tab>

            <!-- ── Tab 6: Interaction Rules ──────────────── -->
            <mat-tab label="Rules">
              <div style="padding:24px; display:flex; flex-direction:column; gap:14px;" formGroupName="interaction_rules">
                <div style="padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px;">
                  <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                    <span style="color:#94a3b8; font-size:13px;">Max Thinking Turns</span>
                    <span style="color:#e2e8f0; font-weight:600; font-size:13px;">{{ form.get('interaction_rules.max_turns')?.value }}</span>
                  </div>
                  <input type="range" min="1" max="50" step="1" formControlName="max_turns" style="width:100%; accent-color:#3b82f6;">
                </div>
                <div style="padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px;">
                  <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                    <span style="color:#94a3b8; font-size:13px;">Temperature</span>
                    <span style="color:#e2e8f0; font-weight:600; font-size:13px;">{{ form.get('interaction_rules.temperature')?.value }}</span>
                  </div>
                  <input type="range" min="0" max="2" step="0.1" formControlName="temperature" style="width:100%; accent-color:#3b82f6;">
                </div>
                <mat-form-field appearance="outline" style="width:100%;">
                  <mat-label>Max Tokens per Response</mat-label>
                  <input matInput type="number" formControlName="max_tokens" min="100" max="32000">
                </mat-form-field>
              </div>
            </mat-tab>

            <!-- ── Tab 7: Skills ─────────────────────────── -->
            <mat-tab label="Skills">
              <div style="padding:24px; display:flex; flex-direction:column; gap:14px;">
                <div style="display:flex; align-items:center; justify-content:space-between;">
                  <p style="margin:0; color:#94a3b8; font-size:13px;">
                    Named capabilities appended to the agent's instructions at runtime
                  </p>
                  <button type="button" (click)="addSkill()"
                          style="display:inline-flex; align-items:center; gap:6px; padding:8px 14px; background:#1e293b; color:#60a5fa; border:1px solid #334155; border-radius:8px; font-size:13px; font-weight:500; cursor:pointer;">
                    <mat-icon style="font-size:16px; width:16px; height:16px;">add</mat-icon>
                    Add Skill
                  </button>
                </div>

                <div *ngIf="skills.length === 0"
                     style="padding:28px; text-align:center; color:#64748b; font-size:13px; background:#1e293b; border:1px dashed #334155; border-radius:10px;">
                  No skills yet. Click "Add Skill" to give this agent a named capability.
                </div>

                <div formArrayName="skills" style="display:flex; flex-direction:column; gap:12px;">
                  <div *ngFor="let s of skills.controls; let i = index" [formGroupName]="i"
                       style="padding:16px; background:#1e293b; border:1px solid #334155; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
                    <div style="display:flex; align-items:center; gap:10px;">
                      <mat-form-field appearance="outline" style="flex:1;">
                        <mat-label>Skill Name</mat-label>
                        <input matInput formControlName="name" placeholder="e.g. Summarization">
                      </mat-form-field>
                      <button type="button" (click)="removeSkill(i)"
                              style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; background:rgba(239,68,68,0.1); color:#ef4444; border:1px solid rgba(239,68,68,0.3); border-radius:8px; cursor:pointer;">
                        <mat-icon style="font-size:18px; width:18px; height:18px;">delete</mat-icon>
                      </button>
                    </div>
                    <mat-form-field appearance="outline" style="width:100%;">
                      <mat-label>Description</mat-label>
                      <input matInput formControlName="description" placeholder="What this skill does">
                    </mat-form-field>
                    <mat-form-field appearance="outline" style="width:100%;">
                      <mat-label>Instructions</mat-label>
                      <textarea matInput formControlName="instructions" rows="3"
                                placeholder="How the agent should apply this skill"></textarea>
                    </mat-form-field>
                  </div>
                </div>
              </div>
            </mat-tab>

            <!-- ── Tab 8: Schedule ───────────────────────── -->
            <mat-tab label="Schedule">
              <div style="padding:24px; display:flex; flex-direction:column; gap:16px;" formGroupName="schedule_config">
                <div style="display:flex; align-items:center; justify-content:space-between; padding:14px 16px; background:#1e293b; border:1px solid #334155; border-radius:10px;">
                  <div>
                    <div style="color:#e2e8f0; font-weight:500; font-size:14px;">Enable Schedule</div>
                    <div style="color:#64748b; font-size:12px; margin-top:2px;">Run this agent automatically on a cron schedule (via Celery beat)</div>
                  </div>
                  <mat-slide-toggle formControlName="enabled" color="primary"></mat-slide-toggle>
                </div>

                <div *ngIf="form.get('schedule_config.enabled')?.value" style="display:flex; flex-direction:column; gap:14px;">
                  <mat-form-field appearance="outline" style="width:100%;">
                    <mat-label>Cron Expression</mat-label>
                    <input matInput formControlName="cron_expression" placeholder="0 9 * * 1-5">
                    <mat-hint>Standard 5-field cron — e.g. "0 9 * * 1-5" = 9 AM on weekdays</mat-hint>
                  </mat-form-field>
                  <mat-form-field appearance="outline" style="width:100%;">
                    <mat-label>Timezone</mat-label>
                    <input matInput formControlName="timezone" placeholder="UTC">
                    <mat-hint>IANA timezone, e.g. "UTC", "America/New_York", "Asia/Kolkata"</mat-hint>
                  </mat-form-field>
                  <mat-form-field appearance="outline" style="width:100%;">
                    <mat-label>Message / Prompt for Scheduled Run</mat-label>
                    <input matInput formControlName="message" placeholder="Execute scheduled task">
                    <mat-hint>The input sent to the agent each time the schedule fires</mat-hint>
                  </mat-form-field>
                </div>
              </div>
            </mat-tab>

          </mat-tab-group>
        </div>

        <!-- Actions -->
        <div style="display:flex; align-items:center; justify-content:flex-end; gap:10px; margin-top:20px;">
          <a routerLink="/agents"
             style="display:inline-flex; align-items:center; gap:6px; padding:10px 18px; background:#1e293b; color:#94a3b8; border:1px solid #334155; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
            Cancel
          </a>
          <button type="submit"
                  [disabled]="form.invalid || saving"
                  style="display:inline-flex; align-items:center; gap:8px; padding:10px 20px; background:#2563eb; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:600; cursor:pointer; transition:background 0.15s;"
                  [style.opacity]="form.invalid || saving ? '0.6' : '1'"
                  [style.cursor]="form.invalid || saving ? 'not-allowed' : 'pointer'">
            <mat-spinner *ngIf="saving" diameter="16" style="display:inline-block;"></mat-spinner>
            <mat-icon *ngIf="!saving" style="font-size:18px; width:18px; height:18px;">{{ isEdit ? 'save' : 'add' }}</mat-icon>
            {{ isEdit ? 'Save Changes' : 'Create Agent' }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class AgentFormComponent implements OnInit {
  form!: FormGroup;
  isEdit = false;
  loading = true;
  saving = false;
  agentId?: string;
  openAIModels: any[] = [];
  anthropicModels: any[] = [];
  toolOptions = TOOL_OPTIONS;
  selectedTools: string[] = [];
  /** Whether to auto-register a WhatsApp channel after agent creation */
  connectWa = false;

  constructor(
    private fb: FormBuilder,
    private svc: AgentsApiService,
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    private snack: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.buildForm();
    this.loadModels();
    this.agentId = this.route.snapshot.paramMap.get('id') || undefined;
    this.isEdit = !!this.agentId && this.agentId !== 'new';
    if (this.isEdit && this.agentId) {
      this.svc.get(this.agentId).subscribe({
        next: res => { this.patchForm(res.data); this.loading = false; },
        error: () => { this.loading = false; }
      });
    } else {
      this.loading = false;
    }
  }

  buildForm(): void {
    this.form = this.fb.group({
      name:         ['', [Validators.required, Validators.maxLength(255)]],
      role:         ['', Validators.required],
      personality:  ['', Validators.required],
      system_prompt:['', [Validators.required, Validators.minLength(10)]],
      model:        ['gpt-4o', Validators.required],
      memory_config: this.fb.group({ enabled: [false], type: ['session'], max_context_tokens: [4096] }),
      interaction_rules: this.fb.group({ max_turns: [10], temperature: [0.7], max_tokens: [2048], top_p: [1.0], stream_output: [true] }),
      guardrails: this.fb.group({ content_filter_enabled: [true], max_cost_per_run_usd: [0.50], rate_limit_rpm: [20], blocked_topics: [[]], allowed_topics: [[]] }),
      schedule_config: this.fb.group({ enabled: [false], cron_expression: ['0 9 * * 1-5'], timezone: ['UTC'], message: ['Execute scheduled task'] }),
      skills: this.fb.array([]),
    });
  }

  get skills(): FormArray { return this.form.get('skills') as FormArray; }

  private makeSkillGroup(skill?: any): FormGroup {
    return this.fb.group({
      id:           [skill?.id || crypto.randomUUID()],
      name:         [skill?.name || '', Validators.required],
      description:  [skill?.description || '', Validators.required],
      instructions: [skill?.instructions || '', Validators.required],
    });
  }

  addSkill(): void { this.skills.push(this.makeSkillGroup()); }
  removeSkill(i: number): void { this.skills.removeAt(i); }

  loadModels(): void {
    this.api.get<any>('/models').subscribe({
      next: res => { this.openAIModels = res.data?.models?.openai || []; this.anthropicModels = res.data?.models?.anthropic || []; }
    });
  }

  patchForm(agent: any): void {
    const sched = agent.schedule_config || {};
    this.form.patchValue({
      name: agent.name, role: agent.role, personality: agent.personality,
      system_prompt: agent.system_prompt, model: agent.model,
      memory_config: agent.memory_config,
      interaction_rules: agent.interaction_rules,
      guardrails: agent.guardrails,
      schedule_config: {
        enabled: sched.enabled || false,
        cron_expression: sched.cron_expression || '0 9 * * 1-5',
        timezone: sched.timezone || 'UTC',
        message: sched.input_payload?.message || 'Execute scheduled task',
      },
    });
    this.selectedTools = agent.tools || [];
    this.skills.clear();
    (agent.skills || []).forEach((s: any) => this.skills.push(this.makeSkillGroup(s)));
  }

  isToolSelected(id: string): boolean { return this.selectedTools.includes(id); }
  toggleTool(id: string): void {
    this.selectedTools = this.isToolSelected(id)
      ? this.selectedTools.filter(t => t !== id)
      : [...this.selectedTools, id];
  }

  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const val = this.form.value;
    const sc = val.schedule_config || {};
    const body: any = {
      name: val.name, role: val.role, personality: val.personality,
      system_prompt: val.system_prompt, model: val.model,
      tools: this.selectedTools,
      memory_config: val.memory_config,
      interaction_rules: val.interaction_rules,
      guardrails: val.guardrails,
      skills: val.skills || [],
      schedule_config: {
        enabled: !!sc.enabled,
        cron_expression: sc.cron_expression || '0 9 * * 1-5',
        timezone: sc.timezone || 'UTC',
        input_payload: { message: sc.message || 'Execute scheduled task' },
      },
    };
    const obs = this.isEdit && this.agentId ? this.svc.update(this.agentId, body) : this.svc.create(body);
    obs.subscribe({
      next: res => {
        this.saving = false;
        const agentId = res.data.id;

        // If the user toggled WhatsApp on and this is a new agent,
        // register the channel now so the QR appears on the detail page.
        if (this.connectWa && !this.isEdit) {
          this.api.post<any>('/channels', {
            agent_id: agentId,
            channel_type: 'whatsapp',
          }).subscribe({
            next: () => this.snack.open('Agent saved — scan QR on the next screen', '✕', { duration: 3000 }),
            error: () => this.snack.open('Agent saved — start WhatsApp from the detail page', '✕', { duration: 3000 }),
          });
        } else {
          this.snack.open('Agent saved successfully', '✕', { duration: 2000 });
        }

        this.router.navigate(['/agents', agentId]);
      },
      error: err => {
        this.saving = false;
        this.snack.open(err.error?.error?.message || 'Failed to save agent', '✕', { duration: 4000 });
      }
    });
  }
}
