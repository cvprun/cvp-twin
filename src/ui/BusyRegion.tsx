import {type ReactNode} from 'react';

interface BusyRegionProps {
  /** 숨은 상태 문구 — 그 화면의 `*.loading` 키, 없으면 `common.loading`. 한 번 읽힌다. */
  label: string;
  /** 기다리는 동안 그릴 골격. 보조 기술에는 보이지 않는다. */
  children: ReactNode;
  /** 골격을 담는 안쪽 상자의 클래스(간격 · 격자). */
  className?: string;
}

/**
 * 결과를 기다리는 영역. 안의 골격은 보조 기술에서 숨기고, 무엇을 기다리는지는 숨은
 * `role="status"` 문구 하나로 알린다 — 막대마다 읽히지 않게.
 */
export default function BusyRegion({label, children, className}: BusyRegionProps) {
  return (
    <div aria-busy="true" data-slot="busy-region">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true" className={className}>
        {children}
      </div>
    </div>
  );
}
