// ============================================================
// JUNO — Agents API Service
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from '../../../core/services/api.service';

export interface Agent {
  id: string;
  name: string;
  role: string;
  personality: string;
  system_prompt: string;
  model: string;
  model_provider: string;
  tools: string[];
  status: string;
  memory_config: MemoryConfig;
  interaction_rules: InteractionRules;
  guardrails: Guardrails;
  skills: Skill[];
  created_at: string;
  updated_at: string;
}

export interface MemoryConfig {
  enabled: boolean;
  type: string;
  max_context_tokens: number;
}

export interface InteractionRules {
  max_turns: number;
  temperature: number;
  max_tokens: number;
  top_p: number;
}

export interface Guardrails {
  content_filter_enabled: boolean;
  max_cost_per_run_usd: number;
  rate_limit_rpm: number;
  blocked_topics: string[];
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  instructions: string;
}

@Injectable({ providedIn: 'root' })
export class AgentsApiService {
  constructor(private api: ApiService) {}

  list(params?: { page?: number; limit?: number; status?: string; search?: string }): Observable<{ data: Agent[]; pagination: any }> {
    return this.api.get<any>('/agents', params as any);
  }

  get(id: string): Observable<{ data: Agent }> {
    return this.api.get<{ data: Agent }>(`/agents/${id}`);
  }

  create(body: Partial<Agent>): Observable<{ data: Agent }> {
    return this.api.post<{ data: Agent }>('/agents', body);
  }

  update(id: string, body: Partial<Agent>): Observable<{ data: Agent }> {
    return this.api.put<{ data: Agent }>(`/agents/${id}`, body);
  }

  delete(id: string): Observable<void> {
    return this.api.delete<void>(`/agents/${id}`);
  }

  sendMockMessage(agentId: string, message: string): Observable<any> {
    return this.api.post<any>('/channels/mock/send', { agent_id: agentId, message });
  }

  getMemory(id: string): Observable<any> {
    return this.api.get<any>(`/agents/${id}/memory`);
  }

  clearMemory(id: string): Observable<any> {
    return this.api.delete<any>(`/agents/${id}/memory`);
  }
}
