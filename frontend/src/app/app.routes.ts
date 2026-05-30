// ============================================================
// JUNO — App Routes (lazy-loaded features)
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.component')
      .then(m => m.DashboardComponent),
  },
  {
    path: 'agents',
    loadComponent: () => import('./features/agents/agent-list/agent-list.component')
      .then(m => m.AgentListComponent),
  },
  {
    path: 'agents/new',
    loadComponent: () => import('./features/agents/agent-form/agent-form.component')
      .then(m => m.AgentFormComponent),
  },
  {
    path: 'agents/:id',
    loadComponent: () => import('./features/agents/agent-detail/agent-detail.component')
      .then(m => m.AgentDetailComponent),
  },
  {
    path: 'agents/:id/edit',
    loadComponent: () => import('./features/agents/agent-form/agent-form.component')
      .then(m => m.AgentFormComponent),
  },
  {
    path: 'workflows',
    loadComponent: () => import('./features/workflows/workflow-list/workflow-list.component')
      .then(m => m.WorkflowListComponent),
  },
  {
    path: 'workflows/new',
    loadComponent: () => import('./features/workflows/workflow-builder/workflow-builder.component')
      .then(m => m.WorkflowBuilderComponent),
  },
  {
    path: 'workflows/:id/edit',
    loadComponent: () => import('./features/workflows/workflow-builder/workflow-builder.component')
      .then(m => m.WorkflowBuilderComponent),
  },
  {
    path: 'executions/:id',
    loadComponent: () => import('./features/executions/execution-detail/execution-detail.component')
      .then(m => m.ExecutionDetailComponent),
  },
  {
    path: 'monitoring',
    loadComponent: () => import('./features/monitoring/monitoring-dashboard.component')
      .then(m => m.MonitoringDashboardComponent),
  },
  { path: '**', redirectTo: '/dashboard' },
];
