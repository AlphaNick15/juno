// ============================================================
// JUNO — WorkflowCanvasService Unit Tests
// Tests node/edge CRUD, backward-edge detection, serialize/deserialize.
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import { TestBed } from '@angular/core/testing';
import { WorkflowCanvasService } from './workflow-canvas.service';

describe('WorkflowCanvasService', () => {
  let svc: WorkflowCanvasService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    svc = TestBed.inject(WorkflowCanvasService);
  });

  // ── Creation ────────────────────────────────────────────────
  it('should be created', () => {
    expect(svc).toBeTruthy();
  });

  it('starts with no nodes or edges', () => {
    expect(svc.nodes$.value.length).toBe(0);
    expect(svc.edges$.value.length).toBe(0);
    expect(svc.isDirty$.value).toBe(false);
  });

  // ── Nodes ───────────────────────────────────────────────────
  it('addNode emits the correct type', () => {
    const n = svc.addNode('agent', { x: 100, y: 100 });
    expect(svc.nodes$.value.length).toBe(1);
    expect(n.type).toBe('agent');
  });

  it('addNode sets isDirty', () => {
    svc.addNode('trigger', { x: 0, y: 0 });
    expect(svc.isDirty$.value).toBe(true);
  });

  it('all four node types can be added', () => {
    (['trigger', 'agent', 'condition', 'output'] as const).forEach(t =>
      svc.addNode(t, { x: 0, y: 0 })
    );
    expect(svc.nodes$.value.length).toBe(4);
  });

  it('removeNode also removes connected edges', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    svc.addEdge(n1.id, n2.id);
    expect(svc.edges$.value.length).toBe(1);

    svc.removeNode(n1.id);
    expect(svc.nodes$.value.length).toBe(1);
    expect(svc.edges$.value.length).toBe(0);
  });

  it('removeNode deselects if the removed node was selected', () => {
    const n = svc.addNode('agent', { x: 0, y: 0 });
    svc.selectNode(n);
    expect(svc.selectedNode$.value).toBe(n);
    svc.removeNode(n.id);
    expect(svc.selectedNode$.value).toBeNull();
  });

  it('updateNodeConfig merges partial config', () => {
    const n = svc.addNode('agent', { x: 0, y: 0 });
    svc.updateNodeConfig(n.id, { label: 'Researcher', config: { agentId: 'abc' } });
    const updated = svc.nodes$.value.find(x => x.id === n.id)!;
    expect(updated.label).toBe('Researcher');
    expect(updated.config['agentId']).toBe('abc');
  });

  it('updateNodePosition moves the node', () => {
    const n = svc.addNode('agent', { x: 0, y: 0 });
    svc.updateNodePosition(n.id, { x: 500, y: 300 });
    const moved = svc.nodes$.value.find(x => x.id === n.id)!;
    expect(moved.position).toEqual({ x: 500, y: 300 });
  });

  // ── Edges ───────────────────────────────────────────────────
  it('addEdge connects two nodes', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    const edge = svc.addEdge(n1.id, n2.id);
    expect(edge).not.toBeNull();
    expect(svc.edges$.value.length).toBe(1);
    expect(edge!.source).toBe(n1.id);
    expect(edge!.target).toBe(n2.id);
  });

  it('addEdge with condition stores it on the edge', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    const edge = svc.addEdge(n1.id, n2.id, 'state.metadata.score >= 7');
    expect(edge!.condition).toBe('state.metadata.score >= 7');
  });

  it('addEdge prevents duplicate connections', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    svc.addEdge(n1.id, n2.id);
    const dup = svc.addEdge(n1.id, n2.id);
    expect(dup).toBeNull();
    expect(svc.edges$.value.length).toBe(1);
  });

  it('removeEdge deletes the edge', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    const edge = svc.addEdge(n1.id, n2.id)!;
    svc.removeEdge(edge.id);
    expect(svc.edges$.value.length).toBe(0);
  });

  it('updateEdge changes edge properties', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    const edge = svc.addEdge(n1.id, n2.id)!;
    svc.updateEdge(edge.id, { label: 'Yes', condition: 'x > 0' });
    const updated = svc.edges$.value.find(e => e.id === edge.id)!;
    expect(updated.label).toBe('Yes');
    expect(updated.condition).toBe('x > 0');
  });

  // ── Backward-edge / cycle detection ─────────────────────────
  it('isBackwardEdge returns false for a forward edge', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    expect(svc.isBackwardEdge(n1.id, n2.id)).toBe(false);
  });

  it('isBackwardEdge returns true when target can reach source', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    svc.addEdge(n1.id, n2.id);
    // n2 → n1 would create a cycle
    expect(svc.isBackwardEdge(n2.id, n1.id)).toBe(true);
  });

  it('addEdge marks a cycle-creating edge as isBackwardEdge', () => {
    const n1 = svc.addNode('agent', { x: 0, y: 0 });
    const n2 = svc.addNode('agent', { x: 200, y: 0 });
    svc.addEdge(n1.id, n2.id);
    const backEdge = svc.addEdge(n2.id, n1.id);
    expect(backEdge!.isBackwardEdge).toBe(true);
  });

  // ── Serialize / deserialize ─────────────────────────────────
  it('serialize captures current state', () => {
    svc.addNode('trigger', { x: 0, y: 0 });
    svc.addNode('agent',   { x: 200, y: 0 });
    const snap = svc.serialize();
    expect(snap.nodes.length).toBe(2);
    expect(snap.edges.length).toBe(0);
  });

  it('deserialize restores nodes and edges exactly', () => {
    const n1 = svc.addNode('trigger', { x: 0, y: 0 });
    const n2 = svc.addNode('agent',   { x: 200, y: 0 });
    svc.addEdge(n1.id, n2.id);
    const snap = svc.serialize();

    svc.clear();
    expect(svc.nodes$.value.length).toBe(0);

    svc.deserialize(snap);
    expect(svc.nodes$.value.length).toBe(2);
    expect(svc.edges$.value.length).toBe(1);
    expect(svc.isDirty$.value).toBe(false); // deserialization resets dirty flag
  });

  it('clear resets all state', () => {
    svc.addNode('agent', { x: 0, y: 0 });
    svc.clear();
    expect(svc.nodes$.value.length).toBe(0);
    expect(svc.edges$.value.length).toBe(0);
    expect(svc.isDirty$.value).toBe(false);
    expect(svc.selectedNode$.value).toBeNull();
    expect(svc.selectedEdge$.value).toBeNull();
  });

  // ── Selection ───────────────────────────────────────────────
  it('selectNode updates selectedNode$', () => {
    const n = svc.addNode('agent', { x: 0, y: 0 });
    svc.selectNode(n);
    expect(svc.selectedNode$.value).toBe(n);
    svc.selectNode(null);
    expect(svc.selectedNode$.value).toBeNull();
  });

  // ── getBezierPath ───────────────────────────────────────────
  it('getBezierPath returns empty string for unknown nodes', () => {
    const fakeEdge = { id: 'e1', source: 'x', target: 'y' };
    expect(svc.getBezierPath(fakeEdge)).toBe('');
  });

  it('getBezierPath returns an SVG path string for known nodes', () => {
    const n1 = svc.addNode('agent', { x: 0,   y: 0 });
    const n2 = svc.addNode('agent', { x: 300, y: 0 });
    const edge = svc.addEdge(n1.id, n2.id)!;
    const path = svc.getBezierPath(edge);
    expect(path).toContain('M ');
    expect(path).toContain('C ');
  });
});
