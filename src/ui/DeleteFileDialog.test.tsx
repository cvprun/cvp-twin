import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import DeleteFileDialog from '@/ui/DeleteFileDialog';

describe('DeleteFileDialog', () => {
  it('renders file name in description', () => {
    render(<DeleteFileDialog open={true} fileName="model.pt" />);
    expect(screen.getByText('model.pt')).toBeInTheDocument();
  });

  it('renders delete and cancel buttons', () => {
    render(<DeleteFileDialog open={true} fileName="model.pt" />);
    expect(screen.getByRole('button', {name: /delete/i})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /cancel/i})).toBeInTheDocument();
  });

  it('disables buttons when deleting', () => {
    render(<DeleteFileDialog open={true} fileName="model.pt" isDeleting={true} />);
    expect(screen.getByRole('button', {name: /deleting/i})).toBeDisabled();
    expect(screen.getByRole('button', {name: /cancel/i})).toBeDisabled();
  });

  it('does not render when closed', () => {
    render(<DeleteFileDialog open={false} fileName="model.pt" />);
    expect(screen.queryByText('Delete File')).not.toBeInTheDocument();
  });

  it('renders custom title and description', () => {
    render(
      <DeleteFileDialog
        open={true}
        title="Delete Folder"
        description="All files inside will also be deleted."
      />
    );
    expect(screen.getByText('Delete Folder')).toBeInTheDocument();
    expect(screen.getByText(/All files inside/)).toBeInTheDocument();
  });

  it('keeps a failure in view and lets the dialog close', () => {
    render(
      <DeleteFileDialog
        open={true}
        fileName="model.pt"
        error="The agent did not answer"
        confirmDisabled
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('The agent did not answer');
    expect(screen.getByRole('button', {name: /delete/i})).toBeDisabled();
    expect(screen.getByRole('button', {name: /cancel/i})).toBeEnabled();
  });

  it('renders custom button labels', () => {
    render(
      <DeleteFileDialog
        open={true}
        fileName="model.pt"
        cancelLabel="취소"
        deleteLabel="삭제"
      />
    );
    expect(screen.getByRole('button', {name: '취소'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: '삭제'})).toBeInTheDocument();
  });
});
