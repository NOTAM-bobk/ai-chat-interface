import { CloseIcon } from "./icons";

export interface ToastData {
  id: number;
  message: string;
}

interface ToastProps {
  toast: ToastData;
  onUndo?: () => void;
  onDismiss: () => void;
}

export function Toast({ toast, onUndo, onDismiss }: ToastProps) {
  return (
    <div className="toast" role="status">
      <span className="toast-message">{toast.message}</span>
      {onUndo ? (
        <button type="button" className="toast-undo" onClick={onUndo}>
          Undo
        </button>
      ) : null}
      <button type="button" className="icon-btn tiny toast-close" onClick={onDismiss} aria-label="Dismiss">
        <CloseIcon />
      </button>
    </div>
  );
}
