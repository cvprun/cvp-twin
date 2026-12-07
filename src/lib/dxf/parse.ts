import {tokenize, type DxfToken} from '@/lib/dxf/tokenize';
import {
  DxfParseError,
  type DxfDocument,
  type DxfEntity,
  type DxfLayer,
  type DxfPoint,
} from '@/lib/dxf/types';

/**
 * `$INSUNITS` → meter 배율. 표에 없는 값(야드·마일 등)은 null 로 떨어뜨려
 * 사람에게 묻는다 — 건축 도면에서 나올 일이 없는 단위를 추측하면 도면 하나가
 * 통째로 어긋난다.
 */
const INSUNITS_TO_METER: Record<number, number> = {
  1: 0.0254, // inch
  2: 0.3048, // foot
  4: 0.001, // millimeter
  5: 0.01, // centimeter
  6: 1, // meter
};

/** `INSERT` 전개 깊이 상한. 블록이 자기를 품는 도면이 실제로 있다. */
const MAX_BLOCK_DEPTH = 4;

/** bulge(원호 매개변수)를 현으로 쪼갤 때의 최대 사잇각. */
const ARC_STEP_DEG = 15;

const DEG2RAD = Math.PI / 180;

/** 엔티티 하나의 원시 그룹들. 코드가 반복되므로 배열로 모은다. */
type RawEntity = {type: string; groups: DxfToken[]};

function firstNumber(groups: DxfToken[], code: number): number | undefined {
  for (const group of groups) {
    if (group.code === code) {
      const value = Number(group.value);
      return Number.isFinite(value) ? value : undefined;
    }
  }
  return undefined;
}

function firstString(groups: DxfToken[], code: number): string | undefined {
  return groups.find(group => group.code === code)?.value;
}

function numberOr(groups: DxfToken[], code: number, fallback: number): number {
  return firstNumber(groups, code) ?? fallback;
}

/** 2×3 아핀 변환. INSERT 의 삽입점·배율·회전을 한 덩어리로 나른다. */
interface Transform {
  ox: number;
  oy: number;
  sx: number;
  sy: number;
  cos: number;
  sin: number;
}

const IDENTITY: Transform = {ox: 0, oy: 0, sx: 1, sy: 1, cos: 1, sin: 0};

function applyTransform(t: Transform, [x, y]: DxfPoint): DxfPoint {
  const px = x * t.sx;
  const py = y * t.sy;
  return [t.ox + px * t.cos - py * t.sin, t.oy + px * t.sin + py * t.cos];
}

/** 배율이 걸린 반지름. 비균등 배율은 타원이 되지만 도면에서는 드물어 평균을 쓴다. */
function scaledRadius(t: Transform, radius: number): number {
  return radius * ((Math.abs(t.sx) + Math.abs(t.sy)) / 2);
}

/**
 * `LWPOLYLINE` 의 bulge 를 현 여러 개로 편다.
 *
 * bulge 는 "사잇각의 1/4 탄젠트" 다. 원호를 그대로 두면 벽 해석이 직선만 다루는
 * 이쪽 파이프라인에서 통째로 사라지므로, 여기서 15° 이하 현으로 쪼갠다 — 곡선
 * 벽은 흔치 않고, 있어도 짧은 직선 몇 개로 충분히 읽힌다.
 */
function bulgeArc(from: DxfPoint, to: DxfPoint, bulge: number): DxfPoint[] {
  const theta = 4 * Math.atan(bulge);
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-9 || Math.abs(theta) < 1e-6) {
    return [];
  }
  const radius = chord / (2 * Math.sin(Math.abs(theta) / 2));
  // 현의 중점에서 수직으로 내려간 곳이 중심이다. 부호가 호의 방향을 정한다.
  const height = Math.sqrt(Math.max(0, radius * radius - (chord / 2) ** 2));
  const midX = (from[0] + to[0]) / 2;
  const midY = (from[1] + to[1]) / 2;
  const sign = bulge > 0 ? 1 : -1;
  const large = Math.abs(theta) > Math.PI ? -1 : 1;
  const cx = midX - (sign * large * height * dy) / chord;
  const cy = midY + (sign * large * height * dx) / chord;

  const startAngle = Math.atan2(from[1] - cy, from[0] - cx);
  const steps = Math.max(1, Math.ceil(Math.abs(theta) / (ARC_STEP_DEG * DEG2RAD)));
  const points: DxfPoint[] = [];
  for (let i = 1; i < steps; i++) {
    const angle = startAngle + (theta * i) / steps;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return points;
}

/** `LINE` → 선분. */
function readLine(raw: RawEntity, layer: string, t: Transform): DxfEntity | null {
  const a = firstNumber(raw.groups, 10);
  const ay = firstNumber(raw.groups, 20);
  const b = firstNumber(raw.groups, 11);
  const by = firstNumber(raw.groups, 21);
  if (a === undefined || ay === undefined || b === undefined || by === undefined) {
    return null;
  }
  return {
    type: 'line',
    layer,
    a: applyTransform(t, [a, ay]),
    b: applyTransform(t, [b, by]),
  };
}

/** `LWPOLYLINE` → 정점 목록. bulge 가 있으면 그 구간만 현으로 편다. */
function readLwPolyline(raw: RawEntity, layer: string, t: Transform): DxfEntity | null {
  // 10/20 이 정점마다 반복되고 42(bulge)는 **직전 정점에** 붙는다. 그래서 코드
  // 순서를 그대로 훑어야 어느 정점의 bulge 인지 알 수 있다.
  const vertices: {point: DxfPoint; bulge: number}[] = [];
  let pendingX: number | undefined;
  for (const group of raw.groups) {
    if (group.code === 10) {
      pendingX = Number(group.value);
    } else if (group.code === 20 && pendingX !== undefined) {
      const y = Number(group.value);
      if (Number.isFinite(pendingX) && Number.isFinite(y)) {
        vertices.push({point: [pendingX, y], bulge: 0});
      }
      pendingX = undefined;
    } else if (group.code === 42 && vertices.length > 0) {
      const bulge = Number(group.value);
      if (Number.isFinite(bulge)) {
        vertices[vertices.length - 1].bulge = bulge;
      }
    }
  }
  if (vertices.length < 2) {
    return null;
  }

  const closed = (numberOr(raw.groups, 70, 0) & 1) === 1;
  const points: DxfPoint[] = [];
  for (let i = 0; i < vertices.length; i++) {
    points.push(vertices[i].point);
    const next = vertices[i + 1] ?? (closed ? vertices[0] : undefined);
    if (next && Math.abs(vertices[i].bulge) > 1e-3) {
      points.push(...bulgeArc(vertices[i].point, next.point, vertices[i].bulge));
    }
  }

  return {
    type: 'polyline',
    layer,
    points: points.map(point => applyTransform(t, point)),
    closed,
  };
}

/** 구형 `POLYLINE` + `VERTEX`… `SEQEND` 체인. */
function readPolylineChain(
  header: RawEntity,
  vertices: RawEntity[],
  layer: string,
  t: Transform
): DxfEntity | null {
  const points: DxfPoint[] = [];
  for (const vertex of vertices) {
    const x = firstNumber(vertex.groups, 10);
    const y = firstNumber(vertex.groups, 20);
    if (x !== undefined && y !== undefined) {
      points.push(applyTransform(t, [x, y]));
    }
  }
  if (points.length < 2) {
    return null;
  }
  return {
    type: 'polyline',
    layer,
    points,
    closed: (numberOr(header.groups, 70, 0) & 1) === 1,
  };
}

function readArc(raw: RawEntity, layer: string, t: Transform): DxfEntity | null {
  const x = firstNumber(raw.groups, 10);
  const y = firstNumber(raw.groups, 20);
  const radius = firstNumber(raw.groups, 40);
  if (x === undefined || y === undefined || radius === undefined) {
    return null;
  }
  return {
    type: 'arc',
    layer,
    center: applyTransform(t, [x, y]),
    radius: scaledRadius(t, radius),
    startDeg: numberOr(raw.groups, 50, 0),
    endDeg: numberOr(raw.groups, 51, 360),
  };
}

function readCircle(raw: RawEntity, layer: string, t: Transform): DxfEntity | null {
  const x = firstNumber(raw.groups, 10);
  const y = firstNumber(raw.groups, 20);
  const radius = firstNumber(raw.groups, 40);
  if (x === undefined || y === undefined || radius === undefined) {
    return null;
  }
  return {
    type: 'circle',
    layer,
    center: applyTransform(t, [x, y]),
    radius: scaledRadius(t, radius),
  };
}

/** 파일을 섹션별 원시 엔티티로 자른다. */
interface Sections {
  header: DxfToken[];
  layers: DxfLayer[];
  blocks: Map<string, {base: DxfPoint; entities: RawEntity[]}>;
  entities: RawEntity[];
}

function split(tokens: DxfToken[]): Sections {
  const header: DxfToken[] = [];
  const layers: DxfLayer[] = [];
  const blocks = new Map<string, {base: DxfPoint; entities: RawEntity[]}>();
  const entities: RawEntity[] = [];

  let section = '';
  let current: RawEntity | null = null;
  let target: RawEntity[] | null = null;
  let blockName: string | null = null;
  let blockGroups: DxfToken[] = [];
  let layerGroups: DxfToken[] | null = null;

  const flushEntity = () => {
    if (current && target) {
      target.push(current);
    }
    current = null;
  };

  const flushLayer = () => {
    if (!layerGroups) {
      return;
    }
    const name = firstString(layerGroups, 2);
    if (name) {
      const color = numberOr(layerGroups, 62, 7);
      layers.push({name, color, frozen: (numberOr(layerGroups, 70, 0) & 1) === 1});
    }
    layerGroups = null;
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (token.code === 0) {
      flushEntity();

      if (token.value === 'SECTION') {
        section = tokens[i + 1]?.code === 2 ? tokens[i + 1].value : '';
        target = section === 'ENTITIES' ? entities : null;
        continue;
      }
      if (token.value === 'ENDSEC') {
        flushLayer();
        section = '';
        target = null;
        continue;
      }

      if (section === 'TABLES') {
        if (token.value === 'LAYER') {
          flushLayer();
          layerGroups = [];
        } else {
          flushLayer();
        }
        continue;
      }

      if (section === 'BLOCKS') {
        if (token.value === 'BLOCK') {
          blockGroups = [];
          blockName = null;
          target = null;
          continue;
        }
        if (token.value === 'ENDBLK') {
          blockName = null;
          target = null;
          continue;
        }
        // 블록 이름은 BLOCK 다음 그룹에서 온다. 첫 엔티티를 만나는 시점에
        // 이름이 정해져 있어야 하므로 여기서 확정한다.
        if (blockName === null) {
          const name = firstString(blockGroups, 2);
          if (name) {
            blockName = name;
            const base: DxfPoint = [
              numberOr(blockGroups, 10, 0),
              numberOr(blockGroups, 20, 0),
            ];
            blocks.set(name, {base, entities: []});
            target = blocks.get(name)!.entities;
          }
        }
        current = {type: token.value, groups: []};
        continue;
      }

      if (section === 'ENTITIES') {
        current = {type: token.value, groups: []};
        target = entities;
        continue;
      }

      continue;
    }

    if (section === 'HEADER') {
      header.push(token);
      continue;
    }
    if (layerGroups) {
      layerGroups.push(token);
      continue;
    }
    if (section === 'BLOCKS' && blockName === null) {
      blockGroups.push(token);
      continue;
    }
    if (current) {
      current.groups.push(token);
    }
  }

  flushEntity();
  flushLayer();

  return {header, layers, blocks, entities};
}

/** `$INSUNITS` 처럼 이름 뒤 값이 따라오는 헤더 변수를 읽는다. */
function headerVar(header: DxfToken[], name: string, code: number): number | undefined {
  for (let i = 0; i < header.length; i++) {
    if (header[i].code === 9 && header[i].value === name) {
      for (let j = i + 1; j < header.length && header[j].code !== 9; j++) {
        if (header[j].code === code) {
          const value = Number(header[j].value);
          return Number.isFinite(value) ? value : undefined;
        }
      }
      return undefined;
    }
  }
  return undefined;
}

/**
 * 원시 엔티티 목록을 우리 형식으로 옮긴다. `INSERT` 는 블록을 전개해 재귀한다.
 *
 * 전개하는 이유: 문·창·기둥은 대개 블록으로 심겨 있다. 전개하지 않으면 도면에서
 * 문이 하나도 보이지 않는다.
 */
function convert(
  raws: RawEntity[],
  sections: Sections,
  transform: Transform,
  depth: number,
  blockName: string | undefined,
  out: DxfEntity[],
  skipped: Record<string, number>
): void {
  for (let i = 0; i < raws.length; i++) {
    const raw = raws[i];
    const layer = firstString(raw.groups, 8) ?? '0';
    let entity: DxfEntity | null = null;

    switch (raw.type) {
      case 'LINE':
        entity = readLine(raw, layer, transform);
        break;
      case 'LWPOLYLINE':
        entity = readLwPolyline(raw, layer, transform);
        break;
      case 'POLYLINE': {
        // VERTEX 들이 뒤따르고 SEQEND 로 끝난다. 그 사이를 함께 소비한다.
        const vertices: RawEntity[] = [];
        let j = i + 1;
        for (; j < raws.length && raws[j].type === 'VERTEX'; j++) {
          vertices.push(raws[j]);
        }
        if (raws[j]?.type === 'SEQEND') {
          j++;
        }
        entity = readPolylineChain(raw, vertices, layer, transform);
        i = j - 1;
        break;
      }
      case 'ARC':
        entity = readArc(raw, layer, transform);
        break;
      case 'CIRCLE':
        entity = readCircle(raw, layer, transform);
        break;
      case 'INSERT': {
        const name = firstString(raw.groups, 2);
        const block = name ? sections.blocks.get(name) : undefined;
        if (!block || depth >= MAX_BLOCK_DEPTH) {
          skipped.INSERT = (skipped.INSERT ?? 0) + 1;
          break;
        }
        const angle = numberOr(raw.groups, 50, 0) * DEG2RAD;
        const sx = numberOr(raw.groups, 41, 1);
        const sy = numberOr(raw.groups, 42, 1);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        // 블록 기준점을 원점으로 되돌린 뒤 삽입점으로 옮긴다.
        const local: Transform = {
          ox:
            numberOr(raw.groups, 10, 0) -
            block.base[0] * sx * cos +
            block.base[1] * sy * sin,
          oy:
            numberOr(raw.groups, 20, 0) -
            block.base[0] * sx * sin -
            block.base[1] * sy * cos,
          sx,
          sy,
          cos,
          sin,
        };
        // 바깥 변환과 합성한다 — 블록 안의 블록도 제자리에 놓인다.
        const composed: Transform = {
          ox: applyTransform(transform, [local.ox, local.oy])[0],
          oy: applyTransform(transform, [local.ox, local.oy])[1],
          sx: transform.sx * local.sx,
          sy: transform.sy * local.sy,
          cos: transform.cos * local.cos - transform.sin * local.sin,
          sin: transform.sin * local.cos + transform.cos * local.sin,
        };
        convert(block.entities, sections, composed, depth + 1, name, out, skipped);
        break;
      }
      case 'VERTEX':
      case 'SEQEND':
        // POLYLINE 이 함께 소비한다. 홀로 오면 무시한다.
        break;
      default:
        skipped[raw.type] = (skipped[raw.type] ?? 0) + 1;
        break;
    }

    if (entity) {
      out.push(blockName ? {...entity, block: blockName} : entity);
    }
  }
}

/**
 * ASCII DXF 한 장을 읽는다.
 *
 * 자체 구현인 이유는 필요한 엔티티가 여섯 종뿐이라서다. 범용 라이브러리는 표면이
 * 훨씬 넓고(3D 솔리드·스플라인·해치 패턴), 그 대부분이 평면도를 벽으로 읽는 데
 * 쓰이지 않는다. DWG 는 독점 포맷이라 여기서 다루지 않는다 — 화면이 "DXF 로
 * 내보내 주세요" 라고 안내한다.
 */
export function parseDxf(text: string): DxfDocument {
  const sections = split(tokenize(text));

  const insunits = headerVar(sections.header, '$INSUNITS', 70);
  const unitScale =
    insunits === undefined ? null : (INSUNITS_TO_METER[insunits] ?? null);

  const extMinX = headerVar(sections.header, '$EXTMIN', 10);
  const extMinY = headerVar(sections.header, '$EXTMIN', 20);
  const extMaxX = headerVar(sections.header, '$EXTMAX', 10);
  const extMaxY = headerVar(sections.header, '$EXTMAX', 20);
  const extents =
    extMinX !== undefined &&
    extMinY !== undefined &&
    extMaxX !== undefined &&
    extMaxY !== undefined
      ? {min: [extMinX, extMinY] as DxfPoint, max: [extMaxX, extMaxY] as DxfPoint}
      : null;

  const entities: DxfEntity[] = [];
  const skipped: Record<string, number> = {};
  convert(sections.entities, sections, IDENTITY, 0, undefined, entities, skipped);

  if (entities.length === 0 && Object.keys(skipped).length === 0) {
    throw new DxfParseError('empty');
  }

  return {unitScale, layers: sections.layers, entities, extents, skipped};
}
