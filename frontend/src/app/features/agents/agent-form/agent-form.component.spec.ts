// ============================================================
// JUNO — AgentFormComponent Tests
// Tests form validation, model selection, tool toggling,
// and the WhatsApp channel wiring at agent-creation time.
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { AgentFormComponent } from './agent-form.component';
import { AgentsApiService } from '../services/agents-api.service';
import { ApiService } from '../../../core/services/api.service';

// ── Helpers ──────────────────────────────────────────────────

function makeAgent(overrides: Partial<any> = {}): any {
  return {
    id: 'agent-uuid-1',
    name: 'Test Agent',
    role: 'Researcher',
    personality: 'Precise and thorough',
    system_prompt: 'You are a research agent that finds accurate information.',
    model: 'gpt-4o',
    tools: ['web_search'],
    memory_config: { enabled: false, type: 'session', max_context_tokens: 4096 },
    interaction_rules: { max_turns: 10, temperature: 0.7, max_tokens: 2048, top_p: 1.0 },
    guardrails: { content_filter_enabled: true, max_cost_per_run_usd: 0.50, rate_limit_rpm: 20 },
    skills: [],
    schedule_config: { enabled: false, cron_expression: '0 9 * * 1-5', timezone: 'UTC' },
    ...overrides,
  };
}

function mockModelsResponse() {
  return {
    data: {
      models: {
        openai: [{ id: 'gpt-4o', display_name: 'GPT-4o', available: true, input_cost: 0.005 }],
        anthropic: [{ id: 'claude-3-5-sonnet-20241022', display_name: 'Claude 3.5 Sonnet', available: false, input_cost: 0.003 }],
      }
    }
  };
}

// ── Test Suite ───────────────────────────────────────────────

describe('AgentFormComponent', () => {
  let component: AgentFormComponent;
  let agentsSvc: jasmine.SpyObj<AgentsApiService>;
  let apiSvc: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    agentsSvc = jasmine.createSpyObj('AgentsApiService', ['get', 'create', 'update', 'sendMockMessage']);
    apiSvc    = jasmine.createSpyObj('ApiService', ['get', 'post', 'put', 'delete']);
    apiSvc.get.and.returnValue(of(mockModelsResponse()));

    await TestBed.configureTestingModule({
      imports: [
        AgentFormComponent,
        HttpClientTestingModule,
        RouterTestingModule,
        ReactiveFormsModule,
        NoopAnimationsModule,
      ],
      providers: [
        { provide: AgentsApiService, useValue: agentsSvc },
        { provide: ApiService, useValue: apiSvc },
        FormBuilder,
        { provide: MatSnackBar, useValue: { open: jasmine.createSpy('open') } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AgentFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  // ── Form setup ───────────────────────────────────────────────
  describe('form initialization', () => {
    it('creates the form with all required controls', () => {
      expect(component.form.get('name')).toBeTruthy();
      expect(component.form.get('role')).toBeTruthy();
      expect(component.form.get('personality')).toBeTruthy();
      expect(component.form.get('system_prompt')).toBeTruthy();
      expect(component.form.get('model')).toBeTruthy();
    });

    it('defaults model to gpt-4o', () => {
      expect(component.form.get('model')!.value).toBe('gpt-4o');
    });

    it('starts invalid (required fields empty)', () => {
      expect(component.form.invalid).toBe(true);
    });

    it('starts with no tools selected', () => {
      expect(component.selectedTools.length).toBe(0);
    });

    it('starts with connectWa false', () => {
      expect(component.connectWa).toBe(false);
    });

    it('loads models from /models on init', () => {
      expect(apiSvc.get).toHaveBeenCalledWith('/models');
      expect(component.openAIModels.length).toBeGreaterThan(0);
    });
  });

  // ── Validation ───────────────────────────────────────────────
  describe('form validation', () => {
    it('name is required', () => {
      const ctrl = component.form.get('name')!;
      ctrl.setValue('');
      expect(ctrl.hasError('required')).toBe(true);
    });

    it('name rejects more than 255 characters', () => {
      const ctrl = component.form.get('name')!;
      ctrl.setValue('a'.repeat(256));
      expect(ctrl.hasError('maxlength')).toBe(true);
    });

    it('system_prompt requires at least 10 characters', () => {
      const ctrl = component.form.get('system_prompt')!;
      ctrl.setValue('short');
      expect(ctrl.hasError('minlength')).toBe(true);
    });

    it('form is valid when all required fields are filled', () => {
      component.form.patchValue({
        name: 'My Agent',
        role: 'Analyst',
        personality: 'Precise',
        system_prompt: 'You are a helpful AI assistant for testing purposes.',
        model: 'gpt-4o',
      });
      expect(component.form.valid).toBe(true);
    });
  });

  // ── Tool toggling ────────────────────────────────────────────
  describe('tool selection', () => {
    it('toggleTool adds a tool', () => {
      component.toggleTool('web_search');
      expect(component.selectedTools).toContain('web_search');
    });

    it('toggleTool removes an already-selected tool', () => {
      component.toggleTool('calculator');
      component.toggleTool('calculator');
      expect(component.selectedTools).not.toContain('calculator');
    });

    it('isToolSelected reflects current selection', () => {
      expect(component.isToolSelected('file_reader')).toBe(false);
      component.toggleTool('file_reader');
      expect(component.isToolSelected('file_reader')).toBe(true);
    });

    it('all 5 tools can be selected simultaneously', () => {
      ['web_search','calculator','http_request','code_executor','file_reader']
        .forEach(t => component.toggleTool(t));
      expect(component.selectedTools.length).toBe(5);
    });
  });

  // ── Skills ───────────────────────────────────────────────────
  describe('skills FormArray', () => {
    it('starts empty', () => {
      expect(component.skills.length).toBe(0);
    });

    it('addSkill appends a new skill group', () => {
      component.addSkill();
      expect(component.skills.length).toBe(1);
    });

    it('removeSkill removes the correct index', () => {
      component.addSkill();
      component.addSkill();
      component.removeSkill(0);
      expect(component.skills.length).toBe(1);
    });
  });

  // ── patchForm (edit mode) ────────────────────────────────────
  describe('patchForm', () => {
    it('patches all fields from an existing agent', () => {
      component.patchForm(makeAgent({ name: 'Patched Name', tools: ['calculator'] }));
      expect(component.form.get('name')!.value).toBe('Patched Name');
      expect(component.selectedTools).toContain('calculator');
    });

    it('populates skills from the agent', () => {
      const agent = makeAgent({
        skills: [{ id: 's1', name: 'Summarization', description: 'Summarize', instructions: 'Be concise' }]
      });
      component.patchForm(agent);
      expect(component.skills.length).toBe(1);
    });
  });

  // ── Submit — create ──────────────────────────────────────────
  describe('submit (create)', () => {
    function fillValidForm(): void {
      component.form.patchValue({
        name: 'New Agent',
        role: 'Writer',
        personality: 'Creative',
        system_prompt: 'You are a creative writing assistant with attention to detail.',
        model: 'gpt-4o',
      });
    }

    it('does not call svc.create when form is invalid', () => {
      component.submit();
      expect(agentsSvc.create).not.toHaveBeenCalled();
    });

    it('calls svc.create with correct payload', fakeAsync(() => {
      fillValidForm();
      agentsSvc.create.and.returnValue(of({ data: makeAgent() }));
      component.toggleTool('web_search');
      component.submit();
      tick();
      expect(agentsSvc.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ name: 'New Agent', tools: ['web_search'] })
      );
    }));

    it('auto-creates WhatsApp channel when connectWa is true', fakeAsync(() => {
      fillValidForm();
      component.connectWa = true;
      agentsSvc.create.and.returnValue(of({ data: makeAgent({ id: 'new-id' }) }));
      apiSvc.post.and.returnValue(of({ data: { id: 'ch1', status: 'pending_qr' } }));

      component.submit();
      tick();

      expect(apiSvc.post).toHaveBeenCalledWith('/channels', jasmine.objectContaining({
        agent_id: 'new-id',
        channel_type: 'whatsapp',
      }));
    }));

    it('does NOT create a WhatsApp channel when connectWa is false', fakeAsync(() => {
      fillValidForm();
      component.connectWa = false;
      agentsSvc.create.and.returnValue(of({ data: makeAgent() }));

      component.submit();
      tick();

      expect(apiSvc.post).not.toHaveBeenCalledWith('/channels', jasmine.anything());
    }));

    it('shows error snack when create fails', fakeAsync(() => {
      fillValidForm();
      agentsSvc.create.and.returnValue(throwError(() => ({ error: { error: { message: 'Name taken' } } })));
      const snack = TestBed.inject(MatSnackBar) as any;

      component.submit();
      tick();

      expect(snack.open).toHaveBeenCalledWith('Name taken', jasmine.any(String), jasmine.any(Object));
      expect(component.saving).toBe(false);
    }));
  });

  // ── Submit — update ──────────────────────────────────────────
  describe('submit (edit)', () => {
    beforeEach(() => {
      component.isEdit = true;
      component.agentId = 'agent-uuid-1';
      component.form.patchValue({
        name: 'Updated Agent',
        role: 'Researcher',
        personality: 'Methodical',
        system_prompt: 'You are a thorough research assistant with deep domain knowledge.',
        model: 'gpt-4o',
      });
    });

    it('calls svc.update instead of create', fakeAsync(() => {
      agentsSvc.update.and.returnValue(of({ data: makeAgent() }));
      component.submit();
      tick();
      expect(agentsSvc.update).toHaveBeenCalledWith('agent-uuid-1', jasmine.any(Object));
      expect(agentsSvc.create).not.toHaveBeenCalled();
    }));
  });
});
