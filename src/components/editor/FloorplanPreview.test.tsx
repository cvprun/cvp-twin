import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import type {Wall} from '@/lib/twin/floorplan';
import FloorplanPreview from '@/components/editor/FloorplanPreview';

const WALLS: Wall[] = [
  {a: [0, 0], b: [12, 0], thickness: 0.2},
  {
    a: [12, 0],
    b: [12, 8],
    thickness: 0.2,
    opening: {kind: 'door', offset: 4, width: 0.9},
  },
  {
    a: [12, 8],
    b: [0, 8],
    thickness: 0.3,
    opening: {kind: 'window', offset: 6, width: 2.4},
  },
];

describe('FloorplanPreview', () => {
  it('벽 수만큼 선을 그린다', () => {
    render(<FloorplanPreview walls={WALLS} />);

    expect(screen.getAllByTestId('floorplan-wall')).toHaveLength(3);
  });

  // 두께를 선 굵기로 그려야 이중선 페어링이 제대로 됐는지 한눈에 보인다.
  it('두께를 선 굵기로 옮긴다', () => {
    render(<FloorplanPreview walls={WALLS} />);

    const lines = screen.getAllByTestId('floorplan-wall');
    expect(lines[0].getAttribute('stroke-width')).toBe('0.2');
    expect(lines[2].getAttribute('stroke-width')).toBe('0.3');
  });

  it('문과 창을 다르게 표시한다', () => {
    render(<FloorplanPreview walls={WALLS} />);

    expect(screen.getAllByTestId('floorplan-opening-door')).toHaveLength(1);
    expect(screen.getAllByTestId('floorplan-opening-window')).toHaveLength(1);
  });

  it('기둥과 슬래브를 그린다', () => {
    render(
      <FloorplanPreview
        walls={WALLS}
        columns={[
          {center: [3, 2], profile: 'round', size: 0.4},
          {center: [9, 6], profile: 'square', size: 0.5},
        ]}
        slab={{center: [6, 4], length: 12, width: 8}}
      />
    );

    expect(screen.getAllByTestId('floorplan-column')).toHaveLength(2);
    expect(screen.getByTestId('floorplan-slab')).toBeInTheDocument();
  });

  // 버리지 않고 보여 줘야 사용자가 레이어 매핑이 틀렸는지 판단할 수 있다.
  it('배정 못 한 개구부를 따로 그린다', () => {
    render(
      <FloorplanPreview
        walls={WALLS}
        unassigned={[{kind: 'door', center: [6, 4], width: 0.9}]}
      />
    );

    expect(screen.getAllByTestId('floorplan-unassigned')).toHaveLength(1);
  });

  // SVG 는 아래로 갈수록 y 가 커지고 도면은 위로 갈수록 커진다. 뒤집지 않으면
  // 미리보기가 도면의 상하 반전이 되어 사용자가 매핑을 헛되이 바꿔 본다.
  it('Y 를 뒤집어 도면과 같은 방향으로 그린다', () => {
    const {container} = render(<FloorplanPreview walls={WALLS} />);

    expect(container.querySelector('g')?.getAttribute('transform')).toBe(
      'scale(1, -1)'
    );
  });

  it('그릴 것이 없으면 빈 상자다', () => {
    const {container} = render(<FloorplanPreview />);

    expect(container.querySelector('svg')).toBeNull();
  });
});
