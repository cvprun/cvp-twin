import {useCallback} from 'react';

import ThreeCanvas, {type ThreeCanvasReady} from '@/components/ThreeCanvas';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'vision/ThreeCanvas',
  component: ThreeCanvas,
  tags: ['autodocs'],
  parameters: {layout: 'fullscreen'},
} satisfies Meta<typeof ThreeCanvas>;

export default meta;
type Story = StoryObj<typeof meta>;

function RotatingCubeDemo() {
  const onReady = useCallback<ThreeCanvasReady>(async ({scene}) => {
    const THREE = await import('three');
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshNormalMaterial();
    const cube = new THREE.Mesh(geometry, material);
    scene.add(cube);

    let raf = 0;
    const tick = () => {
      cube.rotation.x += 0.01;
      cube.rotation.y += 0.012;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div style={{height: '80vh'}}>
      <ThreeCanvas onReady={onReady} />
    </div>
  );
}

export const RotatingCube: Story = {
  args: {onReady: () => undefined},
  render: () => <RotatingCubeDemo />,
};
