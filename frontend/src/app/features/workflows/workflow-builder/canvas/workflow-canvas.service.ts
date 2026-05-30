// ============================================================
// JUNO — Workflow Canvas Service
// Manages graph state: nodes, edges, serialization, cycle detection.
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface CanvasNode {
  id: string;
  type: 'trigger' | 'agent' | 'condition' | 'output';
  label: string;
  config: Record<string, unknown>;
  position: { x: number; y: number };
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  condition?: string;
  isBackwardEdge?: boolean;
}

@Injectable({ providedIn: 'root' })
export class WorkflowCanvasService {
  nodes$ = new BehaviorSubject<CanvasNode[]>([]);
  edges$ = new BehaviorSubject<CanvasEdge[]>([]);
  selectedNode$ = new BehaviorSubject<CanvasNode | null>(null);
  selectedEdge$ = new BehaviorSubject<CanvasEdge | null>(null);
  isDirty$ = new BehaviorSubject<boolean>(false);

  private get nodes(): CanvasNode[] { return this.nodes$.value; }
  private get edges(): CanvasEdge[] { return this.edges$.value; }

  addNode(type: CanvasNode['type'], position: { x: number; y: number }): CanvasNode {
    const id = `${type}-${Date.now()}`;
    const labels: Record<string, string> = {
      trigger: 'Trigger', agent: 'Agent', condition: 'Condition?', output: 'Output'
    };
    const node: CanvasNode = { id, type, label: labels[type], config: {}, position };
    this.nodes$.next([...this.nodes, node]);
    this.isDirty$.next(true);
    return node;
  }

  removeNode(id: string): void {
    this.nodes$.next(this.nodes.filter(n => n.id !== id));
    this.edges$.next(this.edges.filter(e => e.source !== id && e.target !== id));
    if (this.selectedNode$.value?.id === id) this.selectedNode$.next(null);
    this.isDirty$.next(true);
  }

  updateNodeConfig(id: string, config: Partial<CanvasNode>): void {
    this.nodes$.next(this.nodes.map(n => n.id === id ? { ...n, ...config } : n));
    this.isDirty$.next(true);
  }

  updateNodePosition(id: string, position: { x: number; y: number }): void {
    this.nodes$.next(this.nodes.map(n => n.id === id ? { ...n, position } : n));
    this.isDirty$.next(true);
  }

  addEdge(sourceId: string, targetId: string, condition?: string): CanvasEdge | null {
    // Prevent duplicate edges
    if (this.edges.some(e => e.source === sourceId && e.target === targetId)) return null;

    const isBackward = this.isBackwardEdge(sourceId, targetId);
    const edge: CanvasEdge = {
      id: `e-${Date.now()}`,
      source: sourceId,
      target: targetId,
      condition,
      isBackwardEdge: isBackward,
    };
    this.edges$.next([...this.edges, edge]);
    this.isDirty$.next(true);
    return edge;
  }

  removeEdge(id: string): void {
    this.edges$.next(this.edges.filter(e => e.id !== id));
    if (this.selectedEdge$.value?.id === id) this.selectedEdge$.next(null);
    this.isDirty$.next(true);
  }

  updateEdge(id: string, updates: Partial<CanvasEdge>): void {
    this.edges$.next(this.edges.map(e => e.id === id ? { ...e, ...updates } : e));
    this.isDirty$.next(true);
  }

  /** DFS cycle detection: returns true if adding sourceId→targetId would create a cycle
   *  OR if targetId already appears before sourceId in the current graph. */
  isBackwardEdge(sourceId: string, targetId: string): boolean {
    // BFS to see if targetId can reach sourceId via existing edges
    const visited = new Set<string>();
    const queue = [targetId];
    while (queue.length) {
      const current = queue.shift()!;
      if (current === sourceId) return true;  // backward!
      if (visited.has(current)) continue;
      visited.add(current);
      this.edges
        .filter(e => e.source === current && !e.isBackwardEdge)
        .forEach(e => queue.push(e.target));
    }
    return false;
  }

  selectNode(node: CanvasNode | null): void { this.selectedNode$.next(node); }
  selectEdge(edge: CanvasEdge | null): void { this.selectedEdge$.next(edge); }

  serialize(): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
    return {
      nodes: this.nodes.map(n => ({ ...n })),
      edges: this.edges.map(e => ({ ...e })),
    };
  }

  deserialize(def: { nodes: CanvasNode[]; edges: CanvasEdge[] }): void {
    this.nodes$.next((def.nodes || []).map(n => ({ ...n })));
    this.edges$.next((def.edges || []).map(e => ({ ...e })));
    this.selectedNode$.next(null);
    this.selectedEdge$.next(null);
    this.isDirty$.next(false);
  }

  clear(): void {
    this.nodes$.next([]);
    this.edges$.next([]);
    this.selectedNode$.next(null);
    this.selectedEdge$.next(null);
    this.isDirty$.next(false);
  }

  /** SVG cubic bezier path from source node to target node. */
  getBezierPath(edge: CanvasEdge): string {
    const src = this.nodes.find(n => n.id === edge.source);
    const tgt = this.nodes.find(n => n.id === edge.target);
    if (!src || !tgt) return '';

    // Node dimensions: 180px wide, 64px tall — output port at (180,32), input at (0,32)
    const x1 = src.position.x + 180;
    const y1 = src.position.y + 32;
    const x2 = tgt.position.x;
    const y2 = tgt.position.y + 32;

    if (edge.isBackwardEdge) {
      // Dashed arc curving above — quadratic bezier
      const midX = (x1 + x2) / 2;
      const controlY = Math.min(y1, y2) - 100;
      return `M ${x1},${y1} Q ${midX},${controlY} ${x2},${y2}`;
    }

    // Forward cubic bezier — handle curves gently
    const dx = Math.max(Math.abs(x2 - x1) * 0.5, 60);
    return `M ${x1},${y1} C ${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  }
}
