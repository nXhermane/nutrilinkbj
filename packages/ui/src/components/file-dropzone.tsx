import * as React from 'react';

type FileDropzoneRenderProps = {
  isDragging: boolean;
  openFilePicker: () => void;
};

type FileDropzoneProps = {
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFilesSelected: (files: File[]) => void;
  children: (props: FileDropzoneRenderProps) => React.ReactNode;
};

export const FileDropzone = ({
  accept,
  multiple = false,
  disabled = false,
  onFilesSelected,
  children,
}: FileDropzoneProps) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const dragDepth = React.useRef(0);
  const [isDragging, setIsDragging] = React.useState(false);

  const openFilePicker = React.useCallback(() => {
    if (!disabled) {
      inputRef.current?.click();
    }
  }, [disabled]);

  return (
    <div
      onDragEnter={(event) => {
        event.preventDefault();
        if (disabled) return;

        dragDepth.current += 1;
        setIsDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        if (disabled) return;

        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) {
          setIsDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setIsDragging(false);

        if (!disabled && event.dataTransfer.files.length > 0) {
          const files = Array.from(event.dataTransfer.files);
          onFilesSelected(multiple ? files : files.slice(0, 1));
        }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';

          if (files.length > 0) {
            onFilesSelected(files);
          }
        }}
      />
      {/* oxlint-disable-next-line react/refs */}
      {children({ isDragging, openFilePicker })}
    </div>
  );
};
