// ============================================================
// JUNO — Agent List Component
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
import { Agent, AgentsApiService } from '../services/agents-api.service';

@Component({
  selector: 'app-agent-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, MatIconModule,
            MatProgressSpinnerModule, MatMenuModule, MatButtonModule],
  template: `
    <div style="padding:32px; background:#030712; min-height:100vh;">
      <!-- Header -->
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:24px;">
        <div>
          <h1 style="margin:0; font-size:24px; font-weight:700; color:#f9fafb;">Agents</h1>
          <p style="margin:4px 0 0; color:#6b7280; font-size:14px;">Create and manage your AI agents</p>
        </div>
        <a routerLink="/agents/new"
           style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#2563eb; color:#fff; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
          <mat-icon style="font-size:18px; width:18px; height:18px;">add</mat-icon>
          New Agent
        </a>
      </div>

      <!-- Search -->
      <div style="position:relative; margin-bottom:20px; max-width:400px;">
        <mat-icon style="position:absolute; left:12px; top:50%; transform:translateY(-50%); color:#6b7280; font-size:18px; width:18px; height:18px;">search</mat-icon>
        <input
          [(ngModel)]="searchQuery"
          (ngModelChange)="onSearch()"
          placeholder="Search agents..."
          style="width:100%; padding:10px 12px 10px 40px; background:#111827; border:1px solid #374151; border-radius:8px; color:#f9fafb; font-size:14px; outline:none; box-sizing:border-box;">
      </div>

      <!-- Loading -->
      <div *ngIf="loading" style="display:flex; justify-content:center; padding:80px 0;">
        <mat-spinner diameter="40"></mat-spinner>
      </div>

      <!-- Empty state -->
      <div *ngIf="!loading && agents.length === 0"
           style="text-align:center; padding:80px 0;">
        <mat-icon style="color:#374151; font-size:64px; width:64px; height:64px; display:block; margin:0 auto 16px;">smart_toy</mat-icon>
        <p style="color:#6b7280; font-size:16px; margin:0 0 8px;">No agents yet</p>
        <p style="color:#4b5563; font-size:14px; margin:0 0 20px;">Create your first AI agent to get started</p>
        <a routerLink="/agents/new"
           style="display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:#2563eb; color:#fff; border-radius:8px; text-decoration:none; font-size:14px; font-weight:500;">
          <mat-icon style="font-size:18px; width:18px; height:18px;">add</mat-icon>
          Create Agent
        </a>
      </div>

      <!-- Agent grid -->
      <div *ngIf="!loading && agents.length > 0"
           style="display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:16px;">
        <div *ngFor="let agent of agents"
             style="background:#111827; border:1px solid #1f2937; border-radius:12px; padding:20px; cursor:pointer; transition:border-color 0.15s, box-shadow 0.15s;"
             (click)="openAgent(agent.id)"
             (mouseenter)="hovered=agent.id" (mouseleave)="hovered=null"
             [style.border-color]="hovered===agent.id ? '#3b82f6' : '#1f2937'"
             [style.box-shadow]="hovered===agent.id ? '0 0 0 1px #3b82f6' : 'none'">

          <!-- Card header -->
          <div style="display:flex; align-items:flex-start; justify-content:space-between; margin-bottom:12px;">
            <div style="display:flex; align-items:center; gap:12px;">
              <!-- Avatar -->
              <div style="width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:16px; color:#fff; flex-shrink:0;"
                   [style.background]="agent.model_provider === 'openai' ? '#1d4ed8' : '#9333ea'">
                {{ agent.name.charAt(0).toUpperCase() }}
              </div>
              <div>
                <div style="color:#f9fafb; font-weight:600; font-size:15px; line-height:1.3;">{{ agent.name }}</div>
                <div style="color:#9ca3af; font-size:12px; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:180px;">{{ agent.role }}</div>
              </div>
            </div>
            <!-- Menu button -->
            <button mat-icon-button [matMenuTriggerFor]="menu" (click)="$event.stopPropagation()"
                    style="width:28px; height:28px; line-height:28px;">
              <mat-icon style="font-size:18px; color:#6b7280;">more_vert</mat-icon>
            </button>
            <mat-menu #menu="matMenu">
              <a mat-menu-item [routerLink]="['/agents', agent.id]" (click)="$event.stopPropagation()">
                <mat-icon>visibility</mat-icon> View
              </a>
              <a mat-menu-item [routerLink]="['/agents', agent.id, 'edit']" (click)="$event.stopPropagation()">
                <mat-icon>edit</mat-icon> Edit
              </a>
              <button mat-menu-item (click)="deleteAgent(agent, $event)">
                <mat-icon style="color:#ef4444;">delete</mat-icon>
                <span style="color:#ef4444;">Delete</span>
              </button>
            </mat-menu>
          </div>

          <!-- Badges row -->
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:12px;">
            <!-- Status -->
            <span style="padding:2px 8px; border-radius:9999px; font-size:11px; font-weight:500;"
                  [style.background]="agent.status==='idle' ? '#064e3b' : agent.status==='running' ? '#1e3a5f' : '#7f1d1d'"
                  [style.color]="agent.status==='idle' ? '#6ee7b7' : agent.status==='running' ? '#93c5fd' : '#fca5a5'">
              {{ agent.status }}
            </span>
            <!-- Provider -->
            <span style="padding:2px 8px; border-radius:9999px; font-size:11px; font-weight:500; background:#1f2937; color:#9ca3af;">
              {{ agent.model_provider === 'openai' ? '🟢' : '🟠' }} {{ agent.model }}
            </span>
          </div>

          <!-- Tools -->
          <div *ngIf="agent.tools?.length" style="display:flex; flex-wrap:wrap; gap:4px;">
            <span *ngFor="let tool of agent.tools.slice(0,4)"
                  style="padding:2px 6px; background:#1f2937; border:1px solid #374151; border-radius:4px; font-size:11px; color:#9ca3af;">
              {{ tool }}
            </span>
            <span *ngIf="agent.tools.length > 4"
                  style="padding:2px 6px; font-size:11px; color:#6b7280;">
              +{{ agent.tools.length - 4 }}
            </span>
          </div>
          <div *ngIf="!agent.tools?.length" style="font-size:12px; color:#4b5563;">No tools</div>
        </div>
      </div>
    </div>
  `,
})
export class AgentListComponent implements OnInit {
  agents: Agent[] = [];
  loading = true;
  searchQuery = '';
  hovered: string | null = null;

  constructor(private svc: AgentsApiService, private snack: MatSnackBar) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.svc.list({ search: this.searchQuery || undefined }).subscribe({
      next: res => { this.agents = res.data; this.loading = false; },
      error: () => { this.loading = false; this.snack.open('Failed to load agents', '✕', { duration: 3000 }); }
    });
  }

  onSearch(): void {
    if (this.searchQuery.length === 0 || this.searchQuery.length > 2) this.load();
  }

  openAgent(id: string): void { window.location.href = `/agents/${id}`; }

  deleteAgent(agent: Agent, e: Event): void {
    e.stopPropagation();
    if (!confirm(`Delete agent "${agent.name}"? This cannot be undone.`)) return;
    this.svc.delete(agent.id).subscribe({
      next: () => { this.snack.open('Agent deleted', '✕', { duration: 2000 }); this.load(); },
      error: () => this.snack.open('Failed to delete agent', '✕', { duration: 3000 }),
    });
  }
}
