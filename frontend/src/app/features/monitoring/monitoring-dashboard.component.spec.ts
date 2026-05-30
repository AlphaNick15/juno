// ============================================================
// JUNO — MonitoringDashboardComponent Tests
// Tests stats rendering, channel entries, auto-refresh, cleanup.
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { MonitoringDashboardComponent } from './monitoring-dashboard.component';
import { ApiService } from '../../core/services/api.service';

function makeDashboard(overrides: Partial<any> = {}): any {
  return {
    agents:    { total: 3, idle: 2, running: 1, error: 0 },
    workflows: { total: 2, active: 1 },
    executions: { running: 1, completed_today: 5, failed_today: 0 },
    channels:  { mock: 3, whatsapp: 1 },
    costs:     { total_today_usd: 0.0423 },
    recent_executions: [
      { id: 'aaaa-bbbb-cccc-dddd', status: 'completed', estimated_cost_usd: 0.01, created_at: new Date().toISOString() },
    ],
    ...overrides,
  };
}

describe('MonitoringDashboardComponent', () => {
  let component: MonitoringDashboardComponent;
  let apiSvc: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    apiSvc = jasmine.createSpyObj('ApiService', ['get', 'post', 'put', 'delete']);
    apiSvc.get.and.returnValue(of({ data: makeDashboard() }));

    await TestBed.configureTestingModule({
      imports: [
        MonitoringDashboardComponent,
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        { provide: ApiService, useValue: apiSvc },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(MonitoringDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  // ── Initialization ───────────────────────────────────────────
  it('should be created', () => {
    expect(component).toBeTruthy();
  });

  it('calls /monitoring/dashboard on init', () => {
    expect(apiSvc.get).toHaveBeenCalledWith('/monitoring/dashboard');
  });

  it('populates stats after load', () => {
    expect(component.stats).toBeTruthy();
    expect(component.stats.agents.total).toBe(3);
  });

  // ── Stats display ────────────────────────────────────────────
  it('channelEntries returns array of [name, count] tuples', () => {
    const entries = component.channelEntries();
    expect(Array.isArray(entries)).toBe(true);
    expect(entries.length).toBe(2); // mock + whatsapp
    expect(entries.some(([k]) => k === 'mock')).toBe(true);
    expect(entries.some(([k]) => k === 'whatsapp')).toBe(true);
  });

  it('channelEntries returns empty array when no channels', () => {
    component.stats = makeDashboard({ channels: {} });
    expect(component.channelEntries().length).toBe(0);
  });

  it('channelEntries handles null stats gracefully', () => {
    component.stats = null;
    expect(component.channelEntries().length).toBe(0);
  });

  // ── Status color helper ──────────────────────────────────────
  it('statusColor returns green for completed', () => {
    expect(component.statusColor('completed')).toBe('#10b981');
  });

  it('statusColor returns blue for running', () => {
    expect(component.statusColor('running')).toBe('#3b82f6');
  });

  it('statusColor returns red for failed', () => {
    expect(component.statusColor('failed')).toBe('#ef4444');
  });

  it('statusColor returns fallback for unknown status', () => {
    expect(component.statusColor('unknown_xyz')).toBe('#64748b');
  });

  // ── Auto-refresh ─────────────────────────────────────────────
  it('calls API again after 10 seconds (auto-refresh)', fakeAsync(() => {
    apiSvc.get.calls.reset();
    tick(10_000);
    expect(apiSvc.get).toHaveBeenCalledTimes(1); // one more call at 10s
    discardPeriodicTasks();
  }));

  it('calls API twice after 20 seconds', fakeAsync(() => {
    apiSvc.get.calls.reset();
    tick(20_000);
    expect(apiSvc.get).toHaveBeenCalledTimes(2);
    discardPeriodicTasks();
  }));

  // ── Cleanup ──────────────────────────────────────────────────
  it('stops refreshing after destroy', fakeAsync(() => {
    component.ngOnDestroy();
    apiSvc.get.calls.reset();
    tick(30_000);
    // No more calls after destroy
    expect(apiSvc.get).not.toHaveBeenCalled();
    discardPeriodicTasks();
  }));
});
