import {render, screen} from '@testing-library/react';
import {describe, it, expect} from 'vitest';

import ThreeCanvas from '@/components/ThreeCanvas';

describe('ThreeCanvas', () => {
  it('renders the container with not-ready data attribute initially', () => {
    render(<ThreeCanvas onReady={() => undefined} orbitControls={false} />);
    const container = screen.getByTestId('three-canvas');
    expect(container).toBeInTheDocument();
    expect(container).toHaveAttribute('data-ready', 'false');
  });

  it('passes through className', () => {
    render(
      <ThreeCanvas
        onReady={() => undefined}
        orbitControls={false}
        className="custom-class"
      />
    );
    expect(screen.getByTestId('three-canvas')).toHaveClass('custom-class');
  });

  it('renders the loading fallback when provided', () => {
    render(
      <ThreeCanvas
        onReady={() => undefined}
        orbitControls={false}
        loadingFallback={<span>loading three</span>}
      />
    );
    expect(screen.getByText('loading three')).toBeInTheDocument();
  });
});
