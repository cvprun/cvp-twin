import type {Column, Slab, Wall, Opening} from '@/lib/twin/floorplan';
import {cn} from '@/ui/cn';

export interface FloorplanPreviewProps {
  walls?: readonly Wall[];
  columns?: readonly Column[];
  slab?: Slab | null;
  /** 가까운 벽을 못 찾은 개구부. 눈에 띄어야 사용자가 매핑을 고칠 수 있다. */
  unassigned?: readonly Opening[];
  className?: string;
}

/** SVG 안쪽 여백(뷰박스 단위 비율). */
const PADDING = 0.04;

interface Extent {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

function extentOf(props: FloorplanPreviewProps): Extent | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const wall of props.walls ?? []) {
    xs.push(wall.a[0], wall.b[0]);
    ys.push(wall.a[1], wall.b[1]);
  }
  for (const column of props.columns ?? []) {
    xs.push(column.center[0]);
    ys.push(column.center[1]);
  }
  if (props.slab) {
    xs.push(
      props.slab.center[0] - props.slab.length / 2,
      props.slab.center[0] + props.slab.length / 2
    );
    ys.push(
      props.slab.center[1] - props.slab.width / 2,
      props.slab.center[1] + props.slab.width / 2
    );
  }
  if (xs.length === 0) {
    return null;
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = Math.max(maxX - minX, 0.1);
  const height = Math.max(maxY - minY, 0.1);
  const pad = Math.max(width, height) * PADDING;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: width + pad * 2,
    height: height + pad * 2,
  };
}

/**
 * 해석 결과 탑뷰.
 *
 * 3D 로 미리 보여 주지 않는 이유는 셋이다 — 도면 한 장이 벽 수백 장이라 3D
 * 미리보기는 다이얼로그를 굳히고, 여기서 확인하고 싶은 것은 "벽이 도면과 같은
 * 자리에 같은 두께로 잡혔는가" 라는 2D 사실이며, 위에서 본 그림이어야 도면과
 * 눈으로 대조된다.
 *
 * **Y 를 뒤집어 그린다.** SVG 는 아래로 갈수록 y 가 커지고 도면은 위로 갈수록
 * 커진다. 뒤집지 않으면 미리보기가 도면의 상하 반전이 되어, 사용자가 잘못
 * 읽었다고 생각하고 매핑을 헛되이 바꿔 본다.
 */
export default function FloorplanPreview({
  walls = [],
  columns = [],
  slab = null,
  unassigned = [],
  className,
}: FloorplanPreviewProps) {
  const extent = extentOf({walls, columns, slab});

  if (!extent) {
    return <div className={cn('rounded-md border bg-muted/30', className)} />;
  }

  const stroke = Math.max(extent.width, extent.height) * 0.004;

  return (
    <svg
      className={cn('rounded-md border bg-muted/30', className)}
      viewBox={`${extent.minX} ${-(extent.minY + extent.height)} ${extent.width} ${extent.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
    >
      {/* 도면 좌표를 그대로 쓰되 Y 만 뒤집는다. */}
      <g transform="scale(1, -1)">
        {slab && (
          <rect
            x={slab.center[0] - slab.length / 2}
            y={slab.center[1] - slab.width / 2}
            width={slab.length}
            height={slab.width}
            className="fill-muted-foreground/10 stroke-muted-foreground/40"
            strokeWidth={stroke}
            data-testid="floorplan-slab"
          />
        )}

        {walls.map((wall, index) => (
          <line
            key={`wall-${index}`}
            x1={wall.a[0]}
            y1={wall.a[1]}
            x2={wall.b[0]}
            y2={wall.b[1]}
            // 두께를 선 굵기로 그린다 — 이중선 페어링이 제대로 됐는지 한눈에 보인다.
            strokeWidth={wall.thickness}
            strokeLinecap="butt"
            className="stroke-foreground/70"
            data-testid="floorplan-wall"
          />
        ))}

        {walls.map((wall, index) => {
          if (!wall.opening) {
            return null;
          }
          const length = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
          if (length < 1e-6) {
            return null;
          }
          const ux = (wall.b[0] - wall.a[0]) / length;
          const uy = (wall.b[1] - wall.a[1]) / length;
          const from = wall.opening.offset - wall.opening.width / 2;
          const to = wall.opening.offset + wall.opening.width / 2;
          return (
            <line
              key={`opening-${index}`}
              x1={wall.a[0] + ux * from}
              y1={wall.a[1] + uy * from}
              x2={wall.a[0] + ux * to}
              y2={wall.a[1] + uy * to}
              strokeWidth={wall.thickness * 1.2}
              strokeLinecap="butt"
              className={
                wall.opening.kind === 'window' ? 'stroke-sky-500' : 'stroke-background'
              }
              data-testid={`floorplan-opening-${wall.opening.kind}`}
            />
          );
        })}

        {columns.map((column, index) =>
          column.profile === 'round' ? (
            <circle
              key={`column-${index}`}
              cx={column.center[0]}
              cy={column.center[1]}
              r={column.size / 2}
              className="fill-foreground/60"
              data-testid="floorplan-column"
            />
          ) : (
            <rect
              key={`column-${index}`}
              x={column.center[0] - column.size / 2}
              y={column.center[1] - column.size / 2}
              width={column.size}
              height={column.size}
              className="fill-foreground/60"
              data-testid="floorplan-column"
            />
          )
        )}

        {unassigned.map((opening, index) => (
          <circle
            key={`unassigned-${index}`}
            cx={opening.center[0]}
            cy={opening.center[1]}
            r={Math.max(opening.width / 2, stroke * 3)}
            className="fill-destructive/70"
            data-testid="floorplan-unassigned"
          />
        ))}
      </g>
    </svg>
  );
}
