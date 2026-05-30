// ============================================================
// JUNO — Root App Component
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, RouterOutlet, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatIconModule } from '@angular/material/icon';
import { MatRippleModule } from '@angular/material/core';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterModule, RouterOutlet, RouterLinkActive,
            MatSidenavModule, MatIconModule, MatRippleModule],
  template: `
    <mat-sidenav-container class="app-shell">
      <!-- ── Sidenav ─────────────────────────────────── -->
      <mat-sidenav mode="side" opened class="sidenav">

        <!-- Logo -->
        <div class="logo-area">
          <div class="logo-row">
            <mat-icon class="logo-icon">smart_toy</mat-icon>
            <span class="logo-text">JUNO</span>
          </div>
          <p class="logo-sub">AI Agent Orchestration</p>
        </div>

        <!-- Nav -->
        <nav class="nav-section">
          <a class="nav-link" routerLink="/dashboard" routerLinkActive="nav-link--active" matRipple>
            <mat-icon class="nav-icon">dashboard</mat-icon>
            <span class="nav-label">Dashboard</span>
          </a>
          <a class="nav-link" routerLink="/agents" routerLinkActive="nav-link--active" matRipple>
            <mat-icon class="nav-icon">smart_toy</mat-icon>
            <span class="nav-label">Agents</span>
          </a>
          <a class="nav-link" routerLink="/workflows" routerLinkActive="nav-link--active" matRipple>
            <mat-icon class="nav-icon">account_tree</mat-icon>
            <span class="nav-label">Workflows</span>
          </a>
          <a class="nav-link" routerLink="/monitoring" routerLinkActive="nav-link--active" matRipple>
            <mat-icon class="nav-icon">monitor_heart</mat-icon>
            <span class="nav-label">Monitoring</span>
          </a>
        </nav>

        <div class="nav-footer">
          <p>© 2025 Nikhil Jha</p>
        </div>
      </mat-sidenav>

      <!-- ── Content ─────────────────────────────────── -->
      <mat-sidenav-content class="main-content">
        <router-outlet></router-outlet>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: [`
    :host { display: block; height: 100vh; }

    /* Shell */
    .app-shell {
      height: 100vh;
      background: #030712 !important;
    }

    /* Sidenav panel */
    .sidenav {
      width: 220px;
      background: #0f172a !important;
      border-right: 1px solid #1e293b !important;
      display: flex;
      flex-direction: column;
    }

    /* Logo area */
    .logo-area {
      padding: 20px 16px 14px;
      border-bottom: 1px solid #1e293b;
    }
    .logo-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo-icon {
      color: #3b82f6;
      font-size: 26px !important;
      width: 26px !important;
      height: 26px !important;
    }
    .logo-text {
      color: #f1f5f9;
      font-weight: 700;
      font-size: 18px;
      letter-spacing: -0.4px;
    }
    .logo-sub {
      margin: 5px 0 0;
      color: #475569;
      font-size: 11px;
      line-height: 1;
    }

    /* Nav section */
    .nav-section {
      flex: 1;
      padding: 8px 0;
    }

    /* Nav links — full control with flexbox */
    .nav-link {
      display: flex;
      align-items: center;
      gap: 10px;            /* ← gap between icon and text */
      padding: 0 12px;
      height: 42px;
      margin: 2px 8px;
      border-radius: 8px;
      color: #94a3b8;
      cursor: pointer;
      transition: background 0.12s, color 0.12s;
      text-decoration: none;
      position: relative;
      overflow: hidden;
    }
    .nav-link:hover {
      background: rgba(255,255,255,0.05);
      color: #e2e8f0;
    }
    .nav-link--active {
      background: rgba(59,130,246,0.14) !important;
      color: #93c5fd !important;
    }
    .nav-link--active .nav-icon { color: #60a5fa !important; }

    /* Icon in nav */
    .nav-icon {
      font-size: 20px !important;
      width: 20px !important;
      height: 20px !important;
      flex-shrink: 0;
      color: inherit;
    }

    /* Label in nav */
    .nav-label {
      font-size: 14px;
      font-weight: 500;
      color: inherit;
      line-height: 1;
      white-space: nowrap;
    }

    /* Footer */
    .nav-footer {
      padding: 12px 16px;
      border-top: 1px solid #1e293b;
    }
    .nav-footer p {
      margin: 0;
      color: #334155;
      font-size: 10px;
      text-align: center;
    }

    /* Main content */
    .main-content {
      background: #030712 !important;
      overflow: auto;
    }
  `],
})
export class AppComponent {}
