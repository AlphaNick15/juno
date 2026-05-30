// ============================================================
// JUNO — Workflow Canvas Component
// SVG canvas with d3-zoom for pan/zoom and pure SVG mousemove
// for node dragging — NO cdkDrag inside SVG (conflict-free).
// © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
// ============================================================
import {
  ChangeDetectionStrategy, ChangeDetectorRef,
  Component, ElementRef, HostListener,
  NgZone, OnDestroy, OnInit, ViewChild, AfterViewInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { Subject, takeUntil } from 'rxjs';
import * as d3 from 'd3';
import { CanvasEdge, CanvasNode, WorkflowCanvasService } from './workflow-canvas.service';

@Component({
  selector: 'app-workflow-canvas',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #container class="canvas-wrap">

      <!-- SVG canvas -->
      <svg #svgEl class="canvas-svg" (mousemove)="onSvgMouseMove($event)"
           (mouseup)="onSvgMouseUp($event)" (mouseleave)="onSvgMouseUp($event)">
        <defs>
          <marker id="arr"  markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
            <polygon points="0 0, 8 3, 0 6" fill="#4b5563"/>
          </marker>
          <marker id="arr-b" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
            <polygon points="0 0, 8 3, 0 6" fill="#f59e0b"/>
          </marker>
          <!-- Grid pattern -->
          <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="#1e293b"/>
          </pattern>
        </defs>

        <!-- Zoom/pan group -->
        <g #zoomGroup>
          <!-- Grid background -->
          <rect width="4000" height="4000" x="-2000" y="-2000" fill="url(#grid)"/>

          <!-- Edges -->
          <g>
            <g *ngFor="let edge of edges" class="edge-group"
               (click)="selectEdge(edge, $event)" style="cursor:pointer;">
              <!-- Wider invisible hit area -->
              <path [attr.d]="getPath(edge)"
                    stroke="transparent" stroke-width="12" fill="none"/>
              <!-- Visible edge -->
              <path [attr.d]="getPath(edge)"
                    [attr.stroke]="edge.isBackwardEdge ? '#f59e0b' : (selectedEdge?.id===edge.id ? '#3b82f6' : '#334155')"
                    [attr.stroke-dasharray]="edge.isBackwardEdge ? '8,4' : 'none'"
                    [attr.stroke-width]="selectedEdge?.id===edge.id ? 2.5 : 1.5"
                    fill="none"
                    [attr.marker-end]="edge.isBackwardEdge ? 'url(#arr-b)' : 'url(#arr)'"/>
              <!-- Edge label -->
              <text *ngIf="edge.label" [attr.transform]="getEdgeLabelPos(edge)"
                    fill="#64748b" font-size="10" text-anchor="middle"
                    font-family="Inter,sans-serif">{{ edge.label }}</text>
            </g>
          </g>

          <!-- Drawing edge preview -->
          <line *ngIf="drawingEdge"
                [attr.x1]="drawingEdge.x1" [attr.y1]="drawingEdge.y1"
                [attr.x2]="drawingEdge.x2" [attr.y2]="drawingEdge.y2"
                stroke="#3b82f6" stroke-width="1.5" stroke-dasharray="6,3"
                opacity="0.7"/>

          <!-- Nodes -->
          <g *ngFor="let node of nodes" class="node-group"
             [attr.transform]="'translate('+node.position.x+','+node.position.y+')'"
             style="cursor:move;"
             (mousedown)="onNodeMouseDown(node, $event)"
             (click)="selectNode(node, $event)">

            <!-- Node body -->
            <rect width="180" height="64" rx="10"
                  [attr.fill]="getNodeBg(node)"
                  [attr.stroke]="selectedNode?.id===node.id ? '#3b82f6' : getNodeBorder(node)"
                  [attr.stroke-width]="selectedNode?.id===node.id ? 2 : 1.5"/>

            <!-- Left colour accent bar -->
            <rect width="4" height="44" x="0" y="10" rx="2"
                  [attr.fill]="getNodeBorder(node)"/>

            <!-- Icon -->
            <text x="22" y="38" font-size="18" font-family="Material Icons"
                  [attr.fill]="getNodeBorder(node)" text-anchor="middle"
                  dominant-baseline="middle">{{ getNodeIconChar(node) }}</text>

            <!-- Title -->
            <text x="42" y="26" font-size="12" font-weight="600"
                  fill="#f1f5f9" font-family="Inter,sans-serif"
                  dominant-baseline="middle">
              {{ node.label.length > 18 ? node.label.slice(0,17)+'…' : node.label }}
            </text>

            <!-- Subtitle -->
            <text x="42" y="45" font-size="10" fill="#64748b"
                  font-family="Inter,sans-serif" dominant-baseline="middle">
              {{ getSubtitle(node) }}
            </text>

            <!-- Output port -->
            <circle cx="180" cy="32" r="6"
                    [attr.fill]="drawingEdge?.sourceId===node.id ? '#3b82f6' : '#1e293b'"
                    stroke="#475569" stroke-width="1.5"
                    style="cursor:crosshair;"
                    (mousedown)="startEdge(node, $event)"/>

            <!-- Input port -->
            <circle cx="0" cy="32" r="6"
                    fill="#1e293b" stroke="#475569" stroke-width="1.5"
                    style="cursor:crosshair;"
                    (mouseup)="endEdge(node, $event)"/>

          </g>
        </g>
      </svg>

      <!-- Empty state -->
      <div *ngIf="nodes.length===0" class="canvas-empty">
        <mat-icon>account_tree</mat-icon>
        <p>Click a node type in the left panel to add it</p>
        <p style="font-size:12px; color:#334155; margin-top:4px;">Then connect nodes by dragging from the right port to the left port of another node</p>
      </div>

      <!-- Zoom controls (bottom-right) -->
      <div class="zoom-controls">
        <button class="zoom-btn" (click)="zoomIn()" title="Zoom in">+</button>
        <button class="zoom-btn" (click)="zoomReset()" title="Fit view">⊡</button>
        <button class="zoom-btn" (click)="zoomOut()" title="Zoom out">−</button>
      </div>

      <!-- Selection hint -->
      <div *ngIf="selectedEdge" class="edge-hint">
        Edge selected — press <kbd>Delete</kbd> to remove
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; }

    .canvas-wrap {
      position: relative;
      width: 100%;
      height: 100%;
      background: #030712;
      overflow: hidden;
      border-left: 1px solid #0f172a;
    }

    .canvas-svg {
      width: 100%;
      height: 100%;
      display: block;
    }

    .canvas-empty {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      color: #1e293b;
      text-align: center;
    }
    .canvas-empty mat-icon {
      font-size: 56px !important;
      width: 56px !important;
      height: 56px !important;
      color: #1e293b !important;
      margin-bottom: 12px;
    }
    .canvas-empty p {
      margin: 0;
      font-size: 14px;
      color: #334155;
    }

    .zoom-controls {
      position: absolute;
      bottom: 16px;
      right: 16px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .zoom-btn {
      width: 30px;
      height: 30px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 6px;
      color: #94a3b8;
      font-size: 16px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.12s;
    }
    .zoom-btn:hover { background: #334155; color: #f1f5f9; }

    .edge-hint {
      position: absolute;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 4px 12px;
      font-size: 12px;
      color: #94a3b8;
      pointer-events: none;
    }
    .edge-hint kbd {
      background: #0f172a;
      border: 1px solid #475569;
      border-radius: 4px;
      padding: 1px 5px;
      font-size: 11px;
      color: #cbd5e1;
    }
  `],
})
export class WorkflowCanvasComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('svgEl')    svgEl!: ElementRef<SVGSVGElement>;
  @ViewChild('zoomGroup') zoomGroupEl!: ElementRef<SVGGElement>;
  @ViewChild('container') containerEl!: ElementRef<HTMLDivElement>;

  nodes: CanvasNode[] = [];
  edges: CanvasEdge[] = [];
  selectedNode: CanvasNode | null = null;
  selectedEdge: CanvasEdge | null = null;

  // Drag state — pure SVG mousemove, no CDK
  private dragging: {
    nodeId: string;
    startSvgX: number; startSvgY: number;
    startNodeX: number; startNodeY: number;
  } | null = null;

  // Edge drawing state
  drawingEdge: { sourceId: string; x1: number; y1: number; x2: number; y2: number } | null = null;

  private zoomBehavior!: d3.ZoomBehavior<SVGSVGElement, unknown>;
  private destroy$ = new Subject<void>();

  // Material Icons unicode characters for SVG text rendering
  private readonly ICON_CHARS: Record<string, string> = {
    trigger:   'play_circle',
    agent:     'smart_toy',
    condition: 'device_hub',
    output:    'flag',
  };

  constructor(
    public canvasSvc: WorkflowCanvasService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
  ) {}

  ngOnInit(): void {
    this.canvasSvc.nodes$.pipe(takeUntil(this.destroy$)).subscribe(n => {
      this.nodes = n;
      this.cdr.markForCheck();
    });
    this.canvasSvc.edges$.pipe(takeUntil(this.destroy$)).subscribe(e => {
      this.edges = e;
      this.cdr.markForCheck();
    });
    this.canvasSvc.selectedNode$.pipe(takeUntil(this.destroy$)).subscribe(n => {
      this.selectedNode = n;
      this.cdr.markForCheck();
    });
    this.canvasSvc.selectedEdge$.pipe(takeUntil(this.destroy$)).subscribe(e => {
      this.selectedEdge = e;
      this.cdr.markForCheck();
    });
  }

  ngAfterViewInit(): void {
    const svg = d3.select(this.svgEl.nativeElement);
    const zg  = d3.select(this.zoomGroupEl.nativeElement);

    this.zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.08, 4])
      // Don't intercept mousedown on node/port elements — let them drag
      .filter((event: Event) => {
        const t = event.target as Element;
        return !t.closest('.node-group') && !t.closest('.edge-group');
      })
      .on('zoom', (ev: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        zg.attr('transform', ev.transform.toString());
      });

    // Run d3 zoom outside Angular zone to avoid triggering CD on every wheel event
    this.ngZone.runOutsideAngular(() => {
      svg.call(this.zoomBehavior);
    });

    // Deselect on canvas background click
    svg.on('click.deselect', () => {
      if (!this.dragging) {
        this.canvasSvc.selectNode(null);
        this.canvasSvc.selectEdge(null);
        this.cdr.markForCheck();
      }
    });
  }

  // ── Node drag (pure SVG mousemove) ──────────────────────────
  onNodeMouseDown(node: CanvasNode, event: MouseEvent): void {
    if (event.button !== 0) return;
    event.stopPropagation(); // prevent d3 zoom/pan from starting
    event.preventDefault();

    const svgPt = this.toSvgPoint(event);
    this.dragging = {
      nodeId:     node.id,
      startSvgX:  svgPt.x,
      startSvgY:  svgPt.y,
      startNodeX: node.position.x,
      startNodeY: node.position.y,
    };
    this.canvasSvc.selectNode(node);
    this.canvasSvc.selectEdge(null);
  }

  onSvgMouseMove(event: MouseEvent): void {
    if (this.dragging) {
      const pt = this.toSvgPoint(event);
      const dx = pt.x - this.dragging.startSvgX;
      const dy = pt.y - this.dragging.startSvgY;
      this.canvasSvc.updateNodePosition(this.dragging.nodeId, {
        x: this.dragging.startNodeX + dx,
        y: this.dragging.startNodeY + dy,
      });
    }
    if (this.drawingEdge) {
      const pt = this.toSvgPoint(event);
      this.drawingEdge = { ...this.drawingEdge, x2: pt.x, y2: pt.y };
      this.cdr.markForCheck();
    }
  }

  onSvgMouseUp(event: MouseEvent): void {
    this.dragging = null;
    if (this.drawingEdge) {
      this.drawingEdge = null;
      this.cdr.markForCheck();
    }
  }

  // ── Edge drawing ────────────────────────────────────────────
  startEdge(node: CanvasNode, event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();
    const pt = this.toSvgPoint(event);
    this.drawingEdge = {
      sourceId: node.id,
      x1: node.position.x + 180,
      y1: node.position.y + 32,
      x2: pt.x,
      y2: pt.y,
    };
  }

  endEdge(targetNode: CanvasNode, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.drawingEdge || this.drawingEdge.sourceId === targetNode.id) {
      this.drawingEdge = null;
      return;
    }
    const edge = this.canvasSvc.addEdge(this.drawingEdge.sourceId, targetNode.id);
    this.drawingEdge = null;
    if (edge?.isBackwardEdge) {
      const src = this.nodes.find(n => n.id === edge.source);
      const tgt = this.nodes.find(n => n.id === edge.target);
      // Non-blocking notification instead of alert()
      console.info(`Feedback loop: ${src?.label} ↩ ${tgt?.label}`);
    }
  }

  // ── Selection ───────────────────────────────────────────────
  selectNode(node: CanvasNode, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.dragging) {
      this.canvasSvc.selectNode(node);
      this.canvasSvc.selectEdge(null);
    }
  }

  selectEdge(edge: CanvasEdge, event: MouseEvent): void {
    event.stopPropagation();
    this.canvasSvc.selectEdge(edge);
    this.canvasSvc.selectNode(null);
  }

  // ── Keyboard ────────────────────────────────────────────────
  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      // Don't delete if user is typing in an input
      if (['INPUT','TEXTAREA','SELECT'].includes((event.target as Element)?.tagName)) return;
      if (this.selectedNode) {
        this.canvasSvc.removeNode(this.selectedNode.id);
      } else if (this.selectedEdge) {
        this.canvasSvc.removeEdge(this.selectedEdge.id);
      }
    }
    if (event.key === 'Escape') {
      this.canvasSvc.selectNode(null);
      this.canvasSvc.selectEdge(null);
      this.drawingEdge = null;
    }
  }

  // ── Zoom controls ───────────────────────────────────────────
  zoomIn(): void {
    d3.select(this.svgEl.nativeElement)
      .transition().duration(250)
      .call(this.zoomBehavior.scaleBy, 1.35);
  }

  zoomOut(): void {
    d3.select(this.svgEl.nativeElement)
      .transition().duration(250)
      .call(this.zoomBehavior.scaleBy, 0.75);
  }

  zoomReset(): void { this.fitView(); }

  fitView(): void {
    if (!this.nodes.length) {
      d3.select(this.svgEl.nativeElement)
        .transition().duration(300)
        .call(this.zoomBehavior.transform, d3.zoomIdentity);
      return;
    }
    const container = this.containerEl.nativeElement;
    const W = container.clientWidth  || 800;
    const H = container.clientHeight || 600;
    const PADDING = 60;

    const xs = this.nodes.map(n => n.position.x);
    const ys = this.nodes.map(n => n.position.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs) + 180;
    const maxY = Math.max(...ys) + 64;

    const gW = maxX - minX;
    const gH = maxY - minY;
    const scale = Math.min((W - PADDING*2) / gW, (H - PADDING*2) / gH, 1.2);
    const tx = W/2 - (minX + gW/2) * scale;
    const ty = H/2 - (minY + gH/2) * scale;

    d3.select(this.svgEl.nativeElement)
      .transition().duration(350)
      .call(this.zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  }

  // ── Path helpers ────────────────────────────────────────────
  getPath(edge: CanvasEdge): string { return this.canvasSvc.getBezierPath(edge); }

  getEdgeLabelPos(edge: CanvasEdge): string {
    const src = this.nodes.find(n => n.id === edge.source);
    const tgt = this.nodes.find(n => n.id === edge.target);
    if (!src || !tgt) return '';
    const mx = (src.position.x + 180 + tgt.position.x) / 2;
    const my = (src.position.y + 32  + tgt.position.y + 32) / 2 - 8;
    return `translate(${mx},${my})`;
  }

  // ── Node visuals ────────────────────────────────────────────
  getNodeBg(node: CanvasNode): string {
    return { trigger:'#052e16', agent:'#0c1a2e', condition:'#2d1b00', output:'#1a0533' }[node.type] ?? '#111827';
  }

  getNodeBorder(node: CanvasNode): string {
    return { trigger:'#10b981', agent:'#3b82f6', condition:'#f59e0b', output:'#a855f7' }[node.type] ?? '#334155';
  }

  getNodeIconChar(node: CanvasNode): string {
    // Material Icons ligature names rendered as SVG text
    return this.ICON_CHARS[node.type] ?? 'circle';
  }

  getSubtitle(node: CanvasNode): string {
    if (node.type === 'agent') {
      return node.config['agentName'] ? String(node.config['agentName']).slice(0,22) : 'No agent assigned';
    }
    if (node.type === 'condition') {
      const expr = String(node.config['expression'] ?? '');
      return expr ? (expr.length > 22 ? expr.slice(0,19)+'…' : expr) : 'No expression';
    }
    if (node.type === 'trigger') return node.config['triggerType'] ? String(node.config['triggerType']) : 'manual';
    return '';
  }

  // ── Coordinate helper ───────────────────────────────────────
  /** Convert a MouseEvent from screen space to SVG zoom-group space. */
  private toSvgPoint(event: MouseEvent): { x: number; y: number } {
    const svg = this.svgEl.nativeElement;
    const transform = d3.zoomTransform(svg);
    const rect = svg.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    return {
      x: (screenX - transform.x) / transform.k,
      y: (screenY - transform.y) / transform.k,
    };
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
